import type { Database } from "@avazal/db/client";
import { nativeSlackInbox } from "@avazal/db/schema";
import { type ChatWorkspaceId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { and, asc, eq, gt, isNotNull, lte, type SQL } from "drizzle-orm";
import { Clock, Duration, Effect } from "effect";

export interface InboxKey {
  readonly deliveryId: string;
  readonly workspaceId: ChatWorkspaceId;
}

const BATCH = 16;
const LEASE = Duration.toMillis("2 minutes");
const RETENTION = Duration.toMillis("7 days");

export const inboxIdentity = ({ workspaceId, deliveryId }: InboxKey) =>
  and(
    eq(nativeSlackInbox.workspaceId, workspaceId),
    eq(nativeSlackInbox.deliveryId, deliveryId)
  );

const cutoff = (now: number) => new Date(now - RETENTION);
export const withinRetention = (now: number) =>
  gt(nativeSlackInbox.receivedAt, cutoff(now));

export const isRetained = (receivedAt: Date, now: number) =>
  now < receivedAt.getTime() + RETENTION;

export const leaseIsCurrent = (
  { receivedAt, leaseUntil }: { receivedAt: Date; leaseUntil: Date },
  now: number
) => now < leaseUntil.getTime() && isRetained(receivedAt, now);

const leased = (key: InboxKey, leaseUntil: Date) =>
  and(inboxIdentity(key), eq(nativeSlackInbox.availableAt, leaseUntil));

const cleared = { availableAt: null, payload: null };

export const makeInboxLeases = (db: Database["Type"]) => {
  const updateBatch = (
    where: SQL | undefined,
    values: { availableAt: Date } | typeof cleared
  ) => {
    const candidates = db.$with("native_slack_candidates").as(
      db
        .select({
          workspaceId: nativeSlackInbox.workspaceId,
          deliveryId: nativeSlackInbox.deliveryId,
        })
        .from(nativeSlackInbox)
        .where(where)
        .orderBy(asc(nativeSlackInbox.availableAt))
        .limit(BATCH)
        .for("update", { skipLocked: true })
    );

    return db
      .with(candidates)
      .update(nativeSlackInbox)
      .set(values)
      .from(candidates)
      .where(
        and(
          eq(nativeSlackInbox.workspaceId, candidates.workspaceId),
          eq(nativeSlackInbox.deliveryId, candidates.deliveryId)
        )
      );
  };

  const claim = Effect.fn("NativeSlackInboxStore.claim")(function* () {
    const sweepAt = yield* Clock.currentTimeMillis;
    yield* Effect.promise(() =>
      updateBatch(
        and(
          isNotNull(nativeSlackInbox.availableAt),
          lte(nativeSlackInbox.receivedAt, cutoff(sweepAt))
        ),
        cleared
      )
    );
    const now = yield* Clock.currentTimeMillis;
    const leaseUntil = new Date(now + LEASE);
    const rows = yield* Effect.promise(() =>
      updateBatch(
        and(
          lte(nativeSlackInbox.availableAt, new Date(now)),
          withinRetention(now)
        ),
        { availableAt: leaseUntil }
      ).returning({
        workspaceId: nativeSlackInbox.workspaceId,
        deliveryId: nativeSlackInbox.deliveryId,
      })
    );
    return rows.map((row) => ({
      ...row,
      workspaceId: toWorkspaceId(row.workspaceId),
      leaseUntil,
    }));
  });

  const readLease = (key: InboxKey, leaseUntil: Date, withPayload: boolean) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      if (leaseUntil.getTime() <= now) {
        return;
      }
      const [row] = yield* Effect.promise(() =>
        db
          .select({
            receivedAt: nativeSlackInbox.receivedAt,
            ...(withPayload ? { payload: nativeSlackInbox.payload } : {}),
          })
          .from(nativeSlackInbox)
          .where(and(leased(key, leaseUntil), withinRetention(now)))
      );
      return row !== undefined &&
        leaseIsCurrent({ ...row, leaseUntil }, yield* Clock.currentTimeMillis)
        ? row
        : undefined;
    });

  const isActive = Effect.fn("NativeSlackInboxStore.isActive")(
    (key: InboxKey, leaseUntil: Date) =>
      readLease(key, leaseUntil, false).pipe(
        Effect.map((row) => row !== undefined)
      )
  );

  const complete = Effect.fn("NativeSlackInboxStore.complete")(
    (key: InboxKey, leaseUntil: Date, ciphertext?: Uint8Array) =>
      Effect.asVoid(
        Effect.promise(() =>
          db
            .update(nativeSlackInbox)
            .set(cleared)
            .where(
              and(
                leased(key, leaseUntil),
                ciphertext === undefined
                  ? undefined
                  : eq(nativeSlackInbox.payload, ciphertext)
              )
            )
        )
      )
  );

  return { claim, readLease, isActive, complete };
};
