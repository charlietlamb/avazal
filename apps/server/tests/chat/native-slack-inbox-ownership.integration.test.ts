import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { queueBacklog, TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Exit, Fiber } from "effect";
import { makeNativeSlackInboxRecovery } from "../../src/chat/native-slack-inbox-recovery";
import { makeInboxHarness } from "./native-slack-inbox-harness";
import {
  holdDatabaseLock,
  waitForBlockedBy,
} from "./native-slack-inbox-ownership-barrier";
import { ownershipDelivery } from "./native-slack-inbox-ownership-fixture";

const { allowed, harness } = makeInboxHarness();
const TOMBSTONE = { availableAt: null, payload: null };

it.live(harness, 90_000)("native Slack inbox ownership", (it) => {
  it.effect(
    "lets signed intake win while a pruned legacy job is already processing",
    () =>
      Effect.gen(function* () {
        const delivery = yield* ownershipDelivery(
          "ownership-inbox-first",
          allowed
        );
        yield* delivery.pruneMarkers;
        allowed.add(delivery.organizationId);
        const backlog = queueBacklog(yield* TestQueue);
        const barrier = yield* holdDatabaseLock(
          sql`lock table chat_account in access exclusive mode`
        );
        const legacy = yield* Effect.fork(delivery.runLegacy);
        yield* waitForBlockedBy(barrier.pid);
        expect(
          (yield* delivery.deliver.pipe(Effect.timeout("5 seconds"))).status
        ).toBe(200);
        const pending = yield* delivery.entries;
        expect(pending).toHaveLength(1);
        expect(pending[0]?.payload).toBeDefined();
        expect(pending[0]?.payload).not.toBeNull();
        const beforeLegacyResumes = yield* backlog;

        yield* barrier.release;
        yield* Fiber.join(legacy);
        expect(yield* delivery.messages).toEqual([]);
        expect(yield* delivery.markers).toEqual([]);
        expect(yield* delivery.entries).toEqual(pending);
        expect(yield* delivery.runs).toEqual([]);
        expect(yield* backlog).toBe(beforeLegacyResumes);

        yield* yield* makeNativeSlackInboxRecovery;
        expect(yield* delivery.messages).toHaveLength(1);
        expect(yield* delivery.runs).toMatchObject([
          { triggerId: delivery.trigger.id, executor: "native" },
        ]);
        expect(yield* delivery.entries).toMatchObject([TOMBSTONE]);
        expect(yield* backlog).toBeGreaterThan(beforeLegacyResumes);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "atomically commits the winning legacy write and tombstone before acknowledging a signed retry",
    () =>
      Effect.gen(function* () {
        const delivery = yield* ownershipDelivery(
          "ownership-legacy-first",
          allowed
        );
        yield* delivery.pruneMarkers;
        const db = yield* Database;
        const rejected = yield* Effect.scoped(
          Effect.acquireRelease(
            Effect.promise(() =>
              db.execute(
                sql`alter table chat_message add constraint reject_ownership_write check (false) not valid`
              )
            ),
            () =>
              Effect.promise(() =>
                db.execute(
                  sql`alter table chat_message drop constraint reject_ownership_write`
                )
              )
          ).pipe(Effect.zipRight(Effect.exit(delivery.runLegacy)))
        );
        expect(Exit.isFailure(rejected)).toBe(true);
        expect(yield* delivery.messages).toEqual([]);
        expect(yield* delivery.entries).toEqual([]);

        allowed.add(delivery.organizationId);
        const barrier = yield* holdDatabaseLock(
          sql`lock table chat_message in share mode`
        );
        const legacy = yield* Effect.fork(delivery.runLegacy);
        const legacyPid = yield* waitForBlockedBy(barrier.pid);
        const signed = yield* Effect.fork(delivery.deliver);
        const signedWhileLegacyHeld = yield* Effect.race(
          waitForBlockedBy(legacyPid).pipe(Effect.as("waiting")),
          Fiber.await(signed).pipe(Effect.as("finished"))
        );
        const messagesWhileHeld = yield* delivery.messages;
        const entriesWhileHeld = yield* delivery.entries;

        yield* barrier.release;
        yield* Fiber.join(legacy);
        expect((yield* Fiber.join(signed)).status).toBe(200);
        expect(signedWhileLegacyHeld).toBe("waiting");
        expect(messagesWhileHeld).toEqual([]);
        expect(entriesWhileHeld).toEqual([]);
        const imported = yield* delivery.messages;
        expect(imported).toHaveLength(1);
        expect(yield* delivery.markers).toEqual([]);
        expect(yield* delivery.entries).toMatchObject([TOMBSTONE]);

        const scan = yield* makeNativeSlackInboxRecovery;
        const tombstones = yield* delivery.entries;
        yield* scan;
        expect(yield* delivery.messages).toEqual(imported);
        expect(yield* delivery.entries).toEqual(tombstones);
        expect(yield* delivery.runs).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "keeps the legacy receipt intact and leaves a tombstone after pruning",
    () =>
      Effect.gen(function* () {
        const delivery = yield* ownershipDelivery("ownership-receipt", allowed);
        const original = yield* delivery.markers;
        expect(original).toHaveLength(1);
        expect(yield* delivery.messages).toEqual([]);
        yield* delivery.runLegacy;
        const imported = yield* delivery.messages;
        expect(imported).toHaveLength(1);
        expect(yield* delivery.markers).toEqual(original);
        expect(yield* delivery.entries).toMatchObject([TOMBSTONE]);

        const tombstones = yield* delivery.entries;
        yield* delivery.pruneMarkers;
        allowed.add(delivery.organizationId);
        expect((yield* delivery.deliver).status).toBe(200);
        yield* delivery.runLegacy;
        yield* yield* makeNativeSlackInboxRecovery;
        expect(yield* delivery.messages).toEqual(imported);
        expect(yield* delivery.markers).toEqual([]);
        expect(yield* delivery.runs).toEqual([]);
        expect(yield* delivery.entries).toEqual(tombstones);
      }).pipe(Effect.scoped)
  );
});
