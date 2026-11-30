import { expect } from "bun:test";
import { RunControl } from "@avazal/agents/services/run-control";
import { messageRunId } from "@avazal/agents/services/run-ids";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { MemberNamesLive } from "@avazal/chat/repositories/members/member-names";
import { ChatTrackingLive } from "@avazal/chat/repositories/messages/chat-tracking";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { RunDraft } from "@avazal/schema/agents/runs/run";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_REACTION_SIGNALS } from "@avazal/schema/assistant/reactions";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option, Schema } from "effect";
import { Tracking } from "../../src/services/assistant/tracking";
import {
  TrackingLive,
  TrackingVerbs,
} from "../../src/services/assistant/tracking-live";
import {
  EffectsTestLive,
  queue,
  resetFakes,
  slack,
  team,
  x,
} from "../support/effects-harness";

interface Reacted {
  readonly emoji: string;
  readonly on: boolean;
  readonly userId: string;
}

const reacted: Reacted[] = [];
const started: RunDraft[] = [];
const runIds: string[] = [];

const recordingWrites = Layer.mock(ChatWrites, {
  react: (session, _target, emoji, on) =>
    Effect.sync(() => {
      reacted.push({ userId: session.userId, emoji, on });
    }),
});

const recordingRuns = Layer.mock(RunControl, {
  start: (member, draft) =>
    Effect.sync(() => {
      started.push(draft);
      const source = draft.source;
      const id =
        source._tag === "ChatThread" && source.messageId !== undefined
          ? messageRunId(
              member.organizationId,
              source.conversationId,
              source.messageId,
              draft.connectionId
            )
          : messageRunId(member.organizationId, "none", "none", "none");
      runIds.push(id);
      const at = new Date(0);
      return {
        id,
        harness: "devin" as const,
        connectionId: draft.connectionId,
        access: "key" as const,
        title: draft.title ?? "",
        target: null,
        state: "working" as const,
        externalUrl: null,
        replyId: null,
        source: draft.source,
        bound: false,
        requesterId: member.userId,
        lastSeq: 0,
        createdAt: at,
        updatedAt: at,
      };
    }),
});

const TrackingTestLive = TrackingLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ChatTrackingLive,
      recordingWrites,
      recordingRuns,
      ChatReadsLive.pipe(Layer.provide(MemberNamesLive))
    )
  ),
  Layer.provideMerge(EffectsTestLive)
);

const AGENT = {
  connectionId: Schema.decodeSync(AgentConnectionId)("acred_tracking"),
  targetId: null,
};

const reset = Effect.zipRight(
  resetFakes,
  Effect.sync(() => {
    reacted.length = 0;
    started.length = 0;
    runIds.length = 0;
  })
);

const askOf = (message: {
  readonly conversationId: string;
  readonly messageId: string;
}): MessageRef => ({
  source: "chat",
  conversationId: message.conversationId,
  id: message.messageId,
});

const refreshed = () =>
  queue.enqueued.filter(({ job }) => job._tag === "RefreshHome").length;

it.live(TrackingTestLive, 90_000)("Tracking", (it) => {
  it.effect(
    "RX-01: a claim tracks the ask and puts nothing on the message",
    () =>
      Effect.gen(function* () {
        const { owner, message } = yield* team("track-claim");
        yield* reset;
        const tracking = yield* Tracking;

        const view = yield* tracking.claim(owner, askOf(message), {
          signal: true,
        });

        expect(view).toMatchObject({
          stage: "claimed",
          owner: owner.memberId,
          working: false,
        });
        expect(yield* tracking.list(owner, Option.none())).toEqual([
          { ...view, mine: true, ownerName: "track-claim" },
        ]);
        expect(reacted).toEqual([]);
        expect(refreshed()).toBe(1);
      })
  );

  it.effect(
    "turning on claimed adds its emoji as the member, and a release takes it off",
    () =>
      Effect.gen(function* () {
        const { owner, message } = yield* team("track-signal");
        yield* reset;
        yield* (yield* ChatPreferencesStore).set(owner, {
          reactionSignals: {
            ...DEFAULT_REACTION_SIGNALS,
            claimed: { ...DEFAULT_REACTION_SIGNALS.claimed, enabled: true },
          },
        });

        yield* (yield* Tracking).claim(owner, askOf(message), { signal: true });
        yield* (yield* TrackingVerbs).release(owner, askOf(message));

        expect(reacted).toEqual([
          { userId: owner.userId, emoji: "raised_hand", on: true },
          { userId: owner.userId, emoji: "raised_hand", on: false },
        ]);
      })
  );

  it.effect(
    "RX-06: a second claim by another member doesn't steal the ask",
    () =>
      Effect.gen(function* () {
        const { owner, maya, message } = yield* team("track-steal");
        yield* reset;
        const tracking = yield* Tracking;

        yield* tracking.claim(owner, askOf(message), { signal: true });
        const view = yield* tracking.claim(maya, askOf(message), {
          signal: true,
        });

        expect(view.owner).toBe(owner.memberId);
        expect(yield* tracking.list(maya, Option.none())).toEqual([]);
        expect(
          (yield* tracking.list(owner, Option.none())).map(
            ({ owner: by }) => by
          )
        ).toEqual([owner.memberId]);
      })
  );

  it.effect(
    "a conversation lists every tracked ask to its members, named, and nothing to an outsider",
    () =>
      Effect.gen(function* () {
        const { owner, maya, outsider, message } = yield* team("track-chat");
        yield* reset;
        const tracking = yield* Tracking;
        const conversation = Option.some(message.conversationId);

        yield* tracking.claim(owner, askOf(message), { signal: true });
        yield* tracking.link(owner, askOf(message), { linearIssueId: "ENG-7" });

        expect(yield* tracking.list(maya, conversation)).toEqual([
          expect.objectContaining({
            owner: owner.memberId,
            ownerName: "track-chat",
            mine: false,
            issue: { identifier: "ENG-7" },
          }),
        ]);
        expect(yield* tracking.list(maya, Option.none())).toEqual([]);
        expect(yield* tracking.list(outsider, conversation)).toEqual([]);
      })
  );

  it.effect("RX-17: only the member who claimed an ask can link it", () =>
    Effect.gen(function* () {
      const { owner, maya, message } = yield* team("track-link-owner");
      yield* reset;
      const tracking = yield* Tracking;
      yield* tracking.claim(owner, askOf(message), { signal: true });
      reacted.length = 0;

      const refused = yield* Effect.flip(
        tracking.link(maya, askOf(message), { linearIssueId: "ENG-9" })
      );
      expect([refused._tag, refused.message]).toEqual([
        "TrackingNotFound",
        "Only the person who claimed this ask can link it.",
      ]);
      expect(reacted).toEqual([]);

      const linked = yield* tracking.link(owner, askOf(message), {
        linearIssueId: "ENG-9",
      });
      expect(linked.issue).toEqual({ identifier: "ENG-9" });
    })
  );

  it.effect("RX-18: a refused reaction DMs the reactor the reason", () =>
    Effect.gen(function* () {
      const { owner, message } = yield* team("track-refused", "slack");
      yield* reset;

      yield* (yield* TrackingVerbs).refused(
        owner,
        askOf(message),
        "Nothing is tracked on that message yet."
      );

      expect(
        slack.posted.map(({ to, message: sent }) => [
          to.userExternalId,
          sent.text,
        ])
      ).toEqual([
        [
          x("U0OWNER"),
          "Couldn't do that: Nothing is tracked on that message yet.",
        ],
      ]);
    })
  );

  it.effect("RX-07: removing the claim reaction recomputes the row", () =>
    Effect.gen(function* () {
      const { owner, message } = yield* team("track-release");
      yield* reset;
      const tracking = yield* Tracking;

      yield* tracking.claim(owner, askOf(message), { signal: true });
      yield* (yield* TrackingVerbs).release(owner, askOf(message));

      expect(yield* tracking.list(owner, Option.none())).toEqual([]);
    })
  );

  it.effect("RX-05: a double robot reaction starts one run", () =>
    Effect.gen(function* () {
      const { owner, message } = yield* team("track-double");
      yield* reset;
      const tracking = yield* Tracking;

      const first = yield* tracking.startRun(
        owner,
        askOf(message),
        Option.some(AGENT)
      );
      const second = yield* tracking.startRun(
        owner,
        askOf(message),
        Option.none()
      );

      expect(first.runId).toBeDefined();
      expect(new Set(runIds)).toEqual(new Set(runIds.slice(0, 1)));
      expect(runIds[0]).toBe(String(first.runId));
      expect(second.runId).toBe(first.runId);
      expect(second.owner).toBe(owner.memberId);
    })
  );

  it.effect(
    "RX-15: a robot reaction with no default agent DMs the picker, and the pick is written",
    () =>
      Effect.gen(function* () {
        const { owner, message } = yield* team("track-picker", "slack");
        yield* reset;
        const tracking = yield* Tracking;
        const preferences = yield* ChatPreferencesStore;

        yield* tracking.startRun(owner, askOf(message), Option.none());

        expect(started).toEqual([]);
        expect(slack.posted.map(({ to }) => to.userExternalId)).toEqual([
          x("U0OWNER"),
        ]);

        yield* tracking.startRun(owner, askOf(message), Option.some(AGENT));

        expect((yield* preferences.get(owner)).defaultAgent).toEqual(AGENT);
        expect(started).toHaveLength(1);
      })
  );
});
