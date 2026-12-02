import { expect } from "bun:test";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { acceptSlackInboxDelivery } from "@avazal/chat/repositories/slack-delivery-ownership";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatMessage } from "@avazal/db/schema";
import { decodeSlackDelivery } from "@avazal/slack/provider/slack-provider";
import { queueBacklog, TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect, Exit, Fiber } from "effect";
import { SealedNativeSlackInbox } from "../../src/repositories/native-slack-inbox-store";
import { makeInboxHarness } from "./native-slack-inbox-harness";
import {
  holdDatabaseLock,
  holdDatabaseTransaction,
  rejectChatWrites,
  waitForBlockedBy,
} from "./native-slack-inbox-ownership-barrier";
import { ownershipDelivery } from "./native-slack-inbox-ownership-fixture";

const { allowed, harness } = makeInboxHarness();
const DROPPED = { applied: 0, enqueued: 0 };

it.live(harness, 90_000)("native Slack direct ownership", (it) => {
  it.effect(
    "rolls back the direct receipt when signed admission commits during its advisory lock wait",
    () =>
      Effect.gen(function* () {
        const delivery = yield* ownershipDelivery(
          "ownership-direct-loses",
          allowed
        );
        yield* delivery.pruneMarkers;
        const backlog = queueBacklog(yield* TestQueue);
        const before = yield* backlog;
        const { workspaceId, deliveryId } = delivery.job;
        const key = { workspaceId, deliveryId };
        const sealed = yield* SealedTables;
        const [row] = yield* sealed.seal(SealedNativeSlackInbox, [
          { ...key, payload: { rawBody: delivery.rawBody, selections: [] } },
        ]);
        if (row === undefined) {
          return yield* Effect.dieMessage("Missing sealed signed receipt");
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        const signed = yield* holdDatabaseTransaction(async (tx) => {
          expect(
            await acceptSlackInboxDelivery(tx, key, now, row.payload)
          ).toBe(true);
        });
        const direct = yield* Effect.fork(delivery.receiveDirect);
        yield* waitForBlockedBy(
          signed.pid,
          "with ownership_lock as materialized"
        );

        yield* signed.release;
        expect(yield* Fiber.join(direct)).toMatchObject(DROPPED);
        expect(yield* delivery.messages).toEqual([]);
        expect(yield* delivery.markers).toEqual([]);
        expect(yield* delivery.entries).toMatchObject([
          { legacyOwned: false, payload: row.payload },
        ]);
        expect(yield* backlog).toBe(before);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "commits the direct receipt and bodyless tombstone before a waiting signed retry can admit",
    () =>
      Effect.gen(function* () {
        const delivery = yield* ownershipDelivery(
          "ownership-direct-wins",
          allowed
        );
        const original = yield* delivery.markers;
        expect(yield* delivery.receiveDirect).toMatchObject(DROPPED);
        expect(yield* delivery.markers).toEqual(original);
        expect(yield* delivery.entries).toEqual([]);
        yield* delivery.pruneMarkers;

        const chat = yield* ChatStore;
        const { workspaceId, deliveryId } = delivery.job;
        const { changes } = yield* decodeSlackDelivery(delivery.rawBody);
        const rejected = yield* Effect.scoped(
          rejectChatWrites.pipe(
            Effect.zipRight(
              Effect.exit(
                chat.apply(workspaceId, changes, {
                  delivery: { provider: "slack", deliveryId, mode: "direct" },
                })
              )
            )
          )
        );
        expect(Exit.isFailure(rejected)).toBe(true);
        expect(yield* delivery.messages).toEqual([]);
        expect(yield* delivery.markers).toEqual([]);
        expect(yield* delivery.entries).toEqual([]);

        const barrier = yield* holdDatabaseLock(
          sql`lock table ${chatMessage} in share mode`
        );
        const direct = yield* Effect.fork(delivery.receiveDirect);
        const directPid = yield* waitForBlockedBy(barrier.pid);
        yield* Effect.acquireRelease(
          Effect.sync(() => allowed.add(delivery.organizationId)),
          () => Effect.sync(() => allowed.delete(delivery.organizationId))
        );
        const signed = yield* Effect.fork(delivery.deliver);
        yield* waitForBlockedBy(directPid, "pg_advisory_xact_lock");

        yield* barrier.release;
        expect(yield* Fiber.join(direct)).toMatchObject({
          applied: 1,
          enqueued: 0,
        });
        expect((yield* Fiber.join(signed)).status).toBe(200);
        expect(yield* delivery.messages).toHaveLength(1);
        expect(yield* delivery.markers).toHaveLength(1);
        expect(yield* delivery.entries).toMatchObject([
          { availableAt: null, legacyOwned: true, payload: null },
        ]);
        yield* delivery.pruneMarkers;
        expect((yield* delivery.deliver).status).toBe(200);
        expect(yield* delivery.markers).toEqual([]);
        expect(yield* delivery.messages).toHaveLength(1);
        expect(yield* delivery.entries).toMatchObject([
          { availableAt: null, legacyOwned: true, payload: null },
        ]);
      }).pipe(Effect.scoped)
  );
});
