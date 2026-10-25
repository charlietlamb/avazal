import { Clock, Duration, Effect } from "effect";
import { buildEnvelope, emitEvent, sendEnvelope } from "./events";
import type { FakeState } from "./fake-state";
import { unlistedThrottle } from "./harness";
import { changeMembership, revokeUser, uninstallApp } from "./lifecycle";
import {
  editMessage,
  type FakeEvent,
  type FakePostInput,
  postMessage,
  removeMessage,
} from "./messages";
import type { FakePosted, SlackFakeOperations } from "./operations-shape";
import { changeReaction } from "./reactions";
import { addConversation, addUser } from "./setup";
import { disconnectSockets } from "./socket";
import { makeSurfaceOperations } from "./surfaces";
import {
  conversationOf,
  issueToken,
  liveTokenHolders,
  presenceOf,
} from "./workspace-state";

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
      return Effect.map(
        Effect.promise(() => emitEvent(state, now, posted.emitted)),
        (envelope): FakePosted => ({
          channel: posted.channel,
          ts: posted.ts,
          message: posted.message,
          envelope,
        })
      );
    });
  const configure = (f: () => void) => Effect.sync(f);

  return {
    addUser: (input) => Effect.sync(() => addUser(workspace, input)),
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
    setLastRead: (channel, userId, ts) =>
      configure(() =>
        conversationOf(workspace, channel).lastRead.set(userId, ts)
      ),
    addEmoji: (name, url) => configure(() => workspace.emoji.set(name, url)),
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
    uninstall: () => emitting((now) => uninstallApp(workspace, now)),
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
    failNext: (method, status) =>
      configure(() => state.harness.failures.push({ method, status })),
    refuseNext: (method, error) =>
      configure(() =>
        state.harness.failures.push({ method, status: 200, error })
      ),
    grantBotToken: (appId, botUserId) =>
      Effect.sync(() => issueToken(workspace, botUserId, [], appId)),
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
    surfaces: makeSurfaceOperations(workspace),
  };
};
