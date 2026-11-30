import { expect } from "bun:test";
import { RunControl } from "@avazal/agents/services/run-control";
import { ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { MemberNamesLive } from "@avazal/chat/repositories/members/member-names";
import { ChatTrackingLive } from "@avazal/chat/repositories/messages/chat-tracking";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { Database } from "@avazal/db/client";
import { chatTracking } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Member } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Array as Arr, DateTime, Effect, Exit, Layer, Option } from "effect";
import { Tracking } from "../../src/services/assistant/tracking";
import {
  TrackingLive,
  TrackingVerbs,
} from "../../src/services/assistant/tracking-live";
import {
  EffectsTestLive,
  queue,
  resetFakes,
  team,
} from "../support/effects-harness";
import { liveScope } from "./integrity-live-scope";

const ROUNDS = 20;

const TrackingTestLive = TrackingLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ChatTrackingLive,
      Layer.mock(ChatWrites, { react: () => Effect.void }),
      Layer.mock(RunControl, {}),
      ChatReadsLive.pipe(Layer.provide(MemberNamesLive))
    )
  ),
  Layer.provideMerge(EffectsTestLive)
);

const askOf = (message: {
  readonly conversationId: string;
  readonly messageId: string;
}): MessageRef => ({
  source: "chat",
  conversationId: message.conversationId,
  id: message.messageId,
});

const rowOf = (ask: MessageRef) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(chatTracking)
        .where(
          and(
            eq(chatTracking.conversationId, ask.conversationId),
            eq(chatTracking.messageId, ask.id)
          )
        )
    )
  );

const refreshes = () =>
  queue.enqueued.filter(({ job }) => job._tag === "RefreshHome");

const round = (n: number) =>
  Effect.gen(function* () {
    yield* resetFakes;
    const crew = yield* team(`fuzz-track-${n}-${Date.now()}`);
    return { ...crew, ask: askOf(crew.message) };
  });

liveScope(TrackingTestLive, 120_000)("tracking integrity", (it) => {
  it.effect(
    "CC-01: members claiming one ask at the same instant leave exactly one owner, and every claimer is told who it is",
    () =>
      Effect.gen(function* () {
        const tracking = yield* Tracking;
        const outcomes = yield* Effect.forEach(Arr.range(1, ROUNDS), (n) =>
          Effect.gen(function* () {
            const { owner, maya, outsider, ask } = yield* round(n);
            const claimers: readonly Member[] = [owner, maya, outsider];
            const views = yield* Effect.all(
              claimers.map((member) =>
                tracking.claim(member, ask, { signal: true })
              ),
              { concurrency: "unbounded" }
            );
            const rows = yield* rowOf(ask);
            return {
              rows: rows.length,
              stored: String(rows[0]?.ownerMemberId),
              told: new Set(views.map(({ owner: by }) => String(by))),
              eligible: claimers.map(({ memberId }) => String(memberId)),
              refreshed: refreshes().length,
            };
          })
        );
        for (const outcome of outcomes) {
          expect(outcome.rows).toBe(1);
          expect(outcome.eligible).toContain(outcome.stored);
          expect([...outcome.told]).toEqual([outcome.stored]);
          expect(outcome.refreshed).toBe(1);
        }
      })
  );

  it.effect(
    "CC-02: a claim and a done at the same instant end as a claimed or a done ask with one owner, never a mix",
    () =>
      Effect.gen(function* () {
        const tracking = yield* Tracking;
        const verbs = yield* TrackingVerbs;
        const endings = yield* Effect.forEach(Arr.range(1, ROUNDS), (n) =>
          Effect.gen(function* () {
            const { owner, maya, ask } = yield* round(n);
            yield* verbs.watch(owner, ask);
            yield* Effect.all(
              [
                Effect.exit(tracking.claim(maya, ask, { signal: true })),
                verbs.done(owner, ask),
              ],
              { concurrency: "unbounded" }
            );
            const [row] = yield* rowOf(ask);
            return { row, maya: maya.memberId, refreshed: refreshes().length };
          })
        );
        for (const { row, maya, refreshed } of endings) {
          expect(row).toBeDefined();
          expect(["claimed", "done"]).toContain(row?.state);
          expect(row?.ownerMemberId).toBe(maya);
          if (row?.state === "done") {
            expect(row.closedAt).not.toBeNull();
          }
          expect(refreshed).toBeGreaterThanOrEqual(1);
          expect(refreshed).toBeLessThanOrEqual(3);
        }
      })
  );

  it.effect(
    "CC-02: claiming an ask that was already marked done reopens it, and a reopened ask has no close time",
    () =>
      Effect.gen(function* () {
        const tracking = yield* Tracking;
        const verbs = yield* TrackingVerbs;
        const { owner, maya, ask } = yield* round(0);
        yield* verbs.watch(owner, ask);
        yield* verbs.done(owner, ask);
        yield* tracking.claim(maya, ask, { signal: true });
        const [row] = yield* rowOf(ask);
        expect(row?.state).toBe("claimed");
        expect(row?.closedAt).toBeNull();
      })
  );

  it.effect(
    "CC-03: shipped and told at the same instant leave a shipped ask, told or not, with a ship time",
    () =>
      Effect.gen(function* () {
        const tracking = yield* Tracking;
        const outcomes = yield* Effect.forEach(Arr.range(1, ROUNDS), (n) =>
          Effect.gen(function* () {
            const { owner, ask } = yield* round(n);
            yield* tracking.claim(owner, ask, { signal: false });
            const shippedAt = yield* DateTime.now;
            yield* Effect.all(
              [
                Effect.exit(tracking.shipped(ask, shippedAt)),
                Effect.exit(tracking.told(ask, "draft-1")),
              ],
              { concurrency: "unbounded" }
            );
            return yield* rowOf(ask);
          })
        );
        for (const [row] of outcomes) {
          expect(row?.shippedAt).not.toBeNull();
          expect(row?.state).toBe("claimed");
        }
      })
  );

  it.effect(
    "CC-03: told on an ask that never shipped does not mark it told",
    () =>
      Effect.gen(function* () {
        const tracking = yield* Tracking;
        const { owner, ask } = yield* round(0);
        yield* tracking.claim(owner, ask, { signal: false });
        const view = yield* tracking.told(ask, "draft-1");
        expect(view.stage).toBe("claimed");
        const [row] = yield* rowOf(ask);
        expect(row?.toldAt).toBeNull();
      })
  );

  it.effect(
    "QF-04: a Home refresh whose enqueue fails is neither silently lost nor hidden from the verb that caused it",
    () =>
      Effect.gen(function* () {
        const tracking = yield* Tracking;
        const { owner, ask } = yield* round(0);
        queue.crashNext = true;
        const exit = yield* Effect.exit(
          tracking.claim(owner, ask, { signal: false })
        );
        expect(Exit.isFailure(exit) || refreshes().length === 1).toBe(true);
        expect(Option.isSome(Option.fromNullable((yield* rowOf(ask))[0]))).toBe(
          true
        );
      })
  );
});
