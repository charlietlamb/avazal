import { expect } from "bun:test";
import { RunControl } from "@avazal/agents/services/run-control";
import { Tracking } from "@avazal/ambient/services/assistant/tracking";
import { TrackingLive } from "@avazal/ambient/services/assistant/tracking-live";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { MemberNamesLive } from "@avazal/chat/repositories/members/member-names";
import { ChatTrackingLive } from "@avazal/chat/repositories/messages/chat-tracking";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { Database } from "@avazal/db/client";
import { chatTracking } from "@avazal/db/schema";
import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import { DEFAULT_REACTION_SIGNALS } from "@avazal/schema/assistant/reactions";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import {
  EffectsTestLive,
  queue,
  resetFakes,
  tagOf,
  team,
} from "../../../../packages/ambient/tests/support/effects-harness";
import { claimAsk, linkAsk, startAsk } from "../../src/assistant/claim-ask";

const reacted: { readonly userId: string; readonly emoji: string }[] = [];
const started: unknown[] = [];

const recordingWrites = Layer.mock(ChatWrites, {
  react: (session, _target, emoji) =>
    Effect.sync(() => {
      reacted.push({ userId: session.userId, emoji });
    }),
});

const recordingRuns = Layer.mock(RunControl, {
  start: (_member, draft) =>
    Effect.sync(() => {
      started.push(draft);
    }).pipe(Effect.zipRight(Effect.die("a cross-org run must never start"))),
});

const TrackingFuzzLive = TrackingLive.pipe(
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

const reset = Effect.zipRight(
  resetFakes,
  Effect.sync(() => {
    reacted.length = 0;
    started.length = 0;
  })
);

const rowsOf = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(chatTracking)
        .where(eq(chatTracking.organizationId, organizationId))
    )
  );

const signalsOn = (member: Member) =>
  Effect.flatMap(ChatPreferencesStore, (preferences) =>
    preferences.set(member, {
      reactionSignals: {
        ...DEFAULT_REACTION_SIGNALS,
        claimed: { ...DEFAULT_REACTION_SIGNALS.claimed, enabled: true },
      },
    })
  );

const refreshes = () =>
  queue.enqueued.filter(({ job }) => job._tag === "RefreshHome").length;

const forgedRefs = (stolen: ChatMessageRef): readonly ChatMessageRef[] => [
  stolen,
  { ...stolen, messageId: ExternalId.make(`${stolen.messageId}9`) },
  { ...stolen, messageId: ExternalId.make("' OR 1=1 --") },
  {
    ...stolen,
    conversationId: ConversationId.make("chcv_does_not_exist"),
  },
  { ...stolen, conversationId: ConversationId.make("chcv_' OR 1=1 --") },
];

it.live(TrackingFuzzLive, 90_000)("tracking cross-org", (it) => {
  it.effect(
    "AK-16: asks_update claimed on another org's message is TrackingNotFound, with no chat_tracking row, reaction or home refresh in either org",
    () =>
      Effect.gen(function* () {
        const ours = yield* team("ak16-ours");
        const theirs = yield* team("ak16-theirs");
        yield* reset;
        yield* signalsOn(ours.owner);

        const outcomes = yield* Effect.forEach(
          forgedRefs(theirs.message),
          (ref) => tagOf(claimAsk(ours.owner, ref, { signal: true }))
        );

        expect(new Set(outcomes)).toEqual(new Set(["TrackingNotFound"]));
        expect(outcomes).toHaveLength(5);
        expect(yield* rowsOf(ours.owner.organizationId)).toEqual([]);
        expect(yield* rowsOf(theirs.owner.organizationId)).toEqual([]);
        expect(reacted).toEqual([]);
        expect(refreshes()).toBe(0);
      })
  );

  it.effect(
    "AK-16: asks_update link and runs_create on another org's message are TrackingNotFound and start nothing",
    () =>
      Effect.gen(function* () {
        const ours = yield* team("ak16-link-ours");
        const theirs = yield* team("ak16-link-theirs");
        yield* reset;
        yield* (yield* Tracking).claim(
          theirs.owner,
          {
            source: "chat",
            conversationId: theirs.message.conversationId,
            id: theirs.message.messageId,
          },
          { signal: true }
        );
        const before = yield* rowsOf(theirs.owner.organizationId);

        const linked = yield* tagOf(
          linkAsk(ours.owner, theirs.message, { linearIssueId: "ENG-1" })
        );
        const run = yield* tagOf(
          startAsk(ours.owner, theirs.message, Option.some("avazal"))
        );

        expect([linked, run]).toEqual(["TrackingNotFound", "TrackingNotFound"]);
        expect(yield* rowsOf(theirs.owner.organizationId)).toEqual(before);
        expect(yield* rowsOf(ours.owner.organizationId)).toEqual([]);
        expect(started).toEqual([]);
        expect(
          (yield* (yield* ChatPreferencesStore).get(ours.owner)).defaultAgent
        ).toBeNull();
      })
  );

  it.effect(
    "AK-16: the same claim by a member of the message's own conversation writes the row and the reaction, so the refusals are not vacuous",
    () =>
      Effect.gen(function* () {
        const theirs = yield* team("ak16-control");
        yield* reset;
        yield* signalsOn(theirs.owner);

        const view = yield* claimAsk(theirs.owner, theirs.message, {
          signal: true,
        });

        expect(view.stage).toBe("claimed");
        const rows = yield* rowsOf(theirs.owner.organizationId);
        expect(
          rows.map(({ state, ownerMemberId }) => [state, ownerMemberId])
        ).toEqual([["claimed", theirs.owner.memberId]]);
        expect(reacted).toEqual([
          { userId: theirs.owner.userId, emoji: "raised_hand" },
        ]);
        expect(refreshes()).toBe(1);
      })
  );
});
