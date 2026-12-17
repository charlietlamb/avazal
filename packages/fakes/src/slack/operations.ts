import { BOT_SCOPES } from "@avazal/slack/auth/scopes";
import { Clock, Duration, Effect } from "effect";
import { configureChaos } from "./chaos/chaos";
import type { FakeState } from "./fake-state";
import { unlistedThrottle } from "./harness";
import {
  buildEnvelope,
  emitEvent,
  emitEventWithDelivery,
  sendEnvelope,
} from "./http/events";
import { deliverInteraction } from "./http/interactions";
import { disconnectSockets } from "./http/socket";
import { configureCdn } from "./messages/cdn-faults";
import { shareFile, shareMedia } from "./messages/media";
import {
  editMessage,
  type FakeEvent,
  type FakePostInput,
  postMessage,
  removeMessage,
} from "./messages/messages";
import { changeReaction } from "./messages/reactions";
import {
  type FakePosted,
  MARKED,
  type SlackFakeOperations,
} from "./operations-shape";
import { answerMentions } from "./workspace/agents";
import { botEvents } from "./workspace/bot-events";
import { generateWorkspace } from "./workspace/generate";
import {
  changeMembership,
  changeSharing,
  revokeUser,
  selfLeave,
} from "./workspace/lifecycle";
import { addConversation, addUser } from "./workspace/setup";
import { makeSurfaceOperations } from "./workspace/surfaces";
import {
  conversationOf,
  issueToken,
  liveTokenHolders,
  presenceOf,
} from "./workspace/workspace-state";

export const makeOperations = (state: FakeState): SlackFakeOperations => {
  const { workspace } = state;
  const at = <A>(f: (now: number) => A) =>
    Effect.map(Clock.currentTimeMillis, f);
  const emitting = (f: (now: number) => FakeEvent) =>
    Effect.flatMap(Clock.currentTimeMillis, (now) => {
      const emitted = f(now);
      return Effect.promise(() => emitEvent(state, now, emitted));
    });
  const post = (input: FakePostInput) =>
    Effect.flatMap(Clock.currentTimeMillis, (now) => {
      const posted = postMessage(workspace, now, input);
      const followers = [
        ...botEvents(workspace, input, posted),
        ...answerMentions(workspace, now, input, posted).map(
          (answer) => answer.emitted
        ),
      ];
      return Effect.map(
        Effect.promise(async () => {
          const emitted = await emitEventWithDelivery(
            state,
            now,
            posted.emitted
          );
          for (const follower of followers) {
            await emitEvent(state, now, follower);
          }
          return emitted;
        }),
        (emitted): FakePosted => ({
          channel: posted.channel,
          ts: posted.ts,
          message: posted.message,
          ...emitted,
        })
      );
    });
  const configure = (f: () => void) => Effect.sync(f);

  return {
    addUser: (input) => Effect.sync(() => addUser(workspace, input)),
    addAgent: (input) =>
      Effect.sync(() => {
        addUser(workspace, {
          id: input.id,
          name: input.name,
          realName: input.name,
          isBot: true,
        });
        workspace.agents.set(input.id, input);
      }),
    appMentions: () => Effect.sync(() => [...workspace.appMentions]),
    addUsergroup: (input) =>
      configure(() => workspace.usergroups.set(input.id, input)),
    conversation: (id) => Effect.sync(() => workspace.conversations.get(id)),
    presence: (userId) => Effect.sync(() => presenceOf(workspace, userId)),
    user: (id) => Effect.sync(() => workspace.users.get(id)),
    addConversation: (input) =>
      at((now) => addConversation(workspace, now, input)),
    post,
    reply: post,
    edit: (input) => emitting((now) => editMessage(workspace, now, input)),
    remove: (channel, ts) =>
      emitting((now) => removeMessage(workspace, now, channel, ts)),
    react: (input) =>
      emitting((now) => changeReaction(workspace, now, input, true)),
    unreact: (input) =>
      emitting((now) => changeReaction(workspace, now, input, false)),
    join: (input) =>
      emitting((now) => changeMembership(workspace, now, input, true)),
    leave: (input) =>
      emitting((now) => changeMembership(workspace, now, input, false)),
    selfLeave: (input) => emitting((now) => selfLeave(workspace, now, input)),
    share: (input) =>
      emitting((now) => changeSharing(workspace, now, input, true)),
    unshare: (input) =>
      emitting((now) => changeSharing(workspace, now, input, false)),
    setLastRead: (channel, userId, ts) =>
      configure(() =>
        conversationOf(workspace, channel).lastRead.set(userId, ts)
      ),
    markRead: (channel, userId, ts) =>
      Effect.sync(() => {
        const conversation = conversationOf(workspace, channel);
        conversation.lastRead.set(userId, ts);
        return { type: MARKED[conversation.kind], channel, ts };
      }),
    grantToken: (userId, scopes = []) =>
      Effect.sync(() => issueToken(workspace, userId, scopes)),
    consentAs: (userId) =>
      configure(() => {
        state.consent.consentingUser = userId;
      }),
    refuseConsent: () =>
      configure(() => {
        state.consent.refuseNext = true;
      }),
    scopeRequests: () => Effect.sync(() => [...state.consent.requests]),
    revoke: (userId) => emitting((now) => revokeUser(workspace, now, userId)),
    rateLimit: (method, retryAfter, options = {}) =>
      at((now) => {
        const millis = Duration.toMillis(retryAfter);
        state.harness.limits.set(
          method,
          options.calls === undefined
            ? { kind: "until", untilMillis: now + millis }
            : {
                kind: "calls",
                remaining: options.calls,
                retryAfterSeconds: Math.ceil(millis / 1000),
              }
        );
      }),
    clearFaults: () =>
      configure(() => {
        state.harness.failures.length = 0;
        state.harness.limits.clear();
        configureChaos(state.harness.chaos, {});
      }),
    setChaos: (chaos) =>
      configure(() => configureChaos(state.harness.chaos, chaos)),
    chaos: () =>
      Effect.sync(() => ({
        config: state.harness.chaos.config,
        stats: { ...state.harness.chaos.stats },
      })),
    generateWorkspace: (input) =>
      at((now) => generateWorkspace(workspace, now, input)),
    failNext: (method, status) =>
      configure(() => state.harness.failures.push({ method, status })),
    refuseNext: (method, error) =>
      configure(() =>
        state.harness.failures.push({ method, status: 200, error })
      ),
    grantBotToken: (appId, botUserId, scopes = BOT_SCOPES) =>
      Effect.sync(() => issueToken(workspace, botUserId, scopes, appId)),
    message: (channel, ts) =>
      Effect.sync(() => {
        const conversation = workspace.conversations.get(channel);
        return conversation === undefined
          ? undefined
          : [conversation.messages, ...conversation.replies.values()]
              .flat()
              .find((candidate) => candidate.ts === ts);
      }),
    scheduled: () => Effect.sync(() => [...workspace.scheduled.values()]),
    file: (id) => Effect.sync(() => workspace.files.get(id)),
    expireFileUrls: (id) =>
      configure(() => {
        const file = workspace.files.get(id);
        if (file !== undefined) {
          file.urlVersion = (file.urlVersion ?? 0) + 1;
        }
      }),
    pace: (method, interval) =>
      configure(() => {
        if (interval === null) {
          state.harness.pacing.delete(method);
        } else {
          state.harness.pacing.set(method, {
            intervalMs: Duration.toMillis(interval),
            lastCallAt: [],
          });
        }
      }),
    setCdnFaults: (faults) =>
      configure(() => configureCdn(state.harness.cdn, faults)),
    setFileLatency: (latency) =>
      configure(() => {
        state.harness.fileLatencyMs = Duration.toMillis(latency);
      }),
    shareFile: (origin, input) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) => {
        const posted = shareFile(workspace, now, origin, input);
        return Effect.map(
          Effect.promise(() => emitEvent(state, now, posted.emitted)),
          (envelope) => ({
            channel: posted.channel,
            ts: posted.ts,
            message: posted.message,
            envelope,
          })
        );
      }),
    shareMedia: (origin, input) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) => {
        const { id, posted } = shareMedia(workspace, now, origin, input);
        return Effect.map(
          Effect.promise(() => emitEvent(state, now, posted.emitted)),
          (envelope) => ({
            channel: posted.channel,
            ts: posted.ts,
            message: posted.message,
            envelope,
            fileId: id,
          })
        );
      }),
    setLatency: (latency) =>
      configure(() => {
        state.harness.latencyMs = Duration.toMillis(latency);
      }),
    throttleHistory: (on) =>
      configure(() => {
        state.harness.throttle = on ? unlistedThrottle() : undefined;
      }),
    setAutoEvents: (on) =>
      configure(() => {
        state.config.autoEvents = on;
      }),
    requests: () => Effect.sync(() => [...state.harness.requests]),
    deliverTo: (url, signingSecret) =>
      configure(() => {
        state.target = { url, signingSecret };
      }),
    deliver: (envelope, retry) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.promise(() => sendEnvelope(state, envelope, now, retry))
      ),
    pushEvent: (event, userIds = [...liveTokenHolders(workspace)]) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) => {
        const envelope = buildEnvelope(state, now, { event, userIds });
        return Effect.map(
          Effect.promise(() => sendEnvelope(state, envelope, now)),
          (delivery) => ({ envelope, delivery })
        );
      }),
    disconnectSocket: () => configure(() => disconnectSockets(state.hub)),
    emitted: () => Effect.sync(() => [...state.harness.emitted]),
    acks: () => Effect.sync(() => [...state.hub.acks]),
    deliverInteractionsTo: (url, signingSecret) =>
      configure(() => {
        state.interactivity = { url, signingSecret };
      }),
    deliverInteraction: (payload) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.promise(() => deliverInteraction(state, now, payload))
      ),
    views: {
      home: (userId) => Effect.sync(() => state.views.homes.get(userId)),
      modals: () => Effect.sync(() => [...state.views.modals.values()]),
      unfurls: () => Effect.sync(() => [...state.views.unfurls]),
    },
    surfaces: makeSurfaceOperations(workspace),
  };
};
