import { mailOutbox } from "@avazal/db/schema";
import { OutboxStatus } from "@avazal/schema/outbox";
import { and, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { Effect, Option, Schema } from "effect";
import { toMailAccountId } from "../domain/account";
import type { MailEvent } from "../domain/events";
import { appendEvents, type Tx } from "./events";
import type { Lease, OutboxRepositoryShape } from "./outbox";
import {
  claimable,
  decodeOutboxId,
  makeOutboxReader,
  type OutboxRow,
  ownedBy,
} from "./outbox-rows";
import { MailOutbox } from "./sealed-tables";

const decodeStatus = Schema.decodeUnknownSync(OutboxStatus);

const updatedEvent = (row: OutboxRow): MailEvent => ({
  _tag: "outbox.updated",
  accountId: toMailAccountId(row.accountId),
  outboxId: decodeOutboxId(row.id),
  status: decodeStatus(row.status),
  sendAt: row.sendAt,
  attempts: row.attempts,
});

const recordUpdates = async (tx: Tx, rows: readonly OutboxRow[], now: Date) => {
  for (const row of rows) {
    await appendEvents(
      tx,
      {
        accountId: toMailAccountId(row.accountId),
        organizationId: row.organizationId,
      },
      [updatedEvent(row)],
      now
    );
  }
  return rows;
};

const held = (lease: Lease) =>
  and(
    eq(mailOutbox.id, lease.id),
    eq(mailOutbox.status, "sending"),
    eq(mailOutbox.claimedAt, lease.claimedAt)
  );

export const makeOutboxTransitions = Effect.gen(function* () {
  const { db, first, query, sealed } = yield* makeOutboxReader;

  const transition = (
    name: string,
    where: SQL | undefined,
    set: PgUpdateSetSource<typeof mailOutbox>,
    now: Date
  ) =>
    first(name, () =>
      db.transaction(async (tx) => {
        const updated = await tx
          .update(mailOutbox)
          .set({ ...set, updatedAt: now })
          .where(where)
          .returning();
        return recordUpdates(tx, updated, now);
      })
    );

  return {
    insert: (entry) =>
      sealed
        .seal(MailOutbox, [
          {
            id: entry.id,
            organizationId: entry.organizationId,
            userId: entry.userId,
            accountId: entry.accountId,
            source: entry.source,
            sourceId: entry.sourceId,
            message: entry.message,
            acknowledged: [...entry.acknowledged],
            lastError: null,
            messageId: entry.message.messageId,
            sendAt: entry.sendAt,
            createdAt: entry.now,
            updatedAt: entry.now,
          },
        ])
        .pipe(
          Effect.flatMap((values) =>
            first("insert", () =>
              db.transaction(async (tx) => {
                const rows = await tx
                  .insert(mailOutbox)
                  .values(
                    values.map((row) => ({ ...row, status: "scheduled" }))
                  )
                  .returning();
                return recordUpdates(tx, rows, entry.now);
              })
            )
          ),
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.dieMessage("outbox insert returned no row"),
              onSome: Effect.succeed,
            })
          ),
          Effect.annotateLogs({ outboxId: entry.id })
        ),
    claim: (id, now, leaseExpiredBefore) =>
      transition(
        "claim",
        and(eq(mailOutbox.id, id), claimable(now, leaseExpiredBefore)),
        {
          status: "sending",
          attempts: sql`${mailOutbox.attempts} + 1`,
          claimedAt: now,
        },
        now
      ).pipe(Effect.annotateLogs({ outboxId: id })),
    cancel: (owner, id, now) =>
      transition(
        "cancel",
        and(
          eq(mailOutbox.id, id),
          ownedBy(owner),
          eq(mailOutbox.status, "scheduled")
        ),
        { status: "cancelled" },
        now
      ).pipe(Effect.annotateLogs({ outboxId: id })),
    reschedule: (owner, id, sendAt, now) =>
      transition(
        "reschedule",
        and(
          eq(mailOutbox.id, id),
          ownedBy(owner),
          eq(mailOutbox.status, "scheduled")
        ),
        { sendAt },
        now
      ).pipe(Effect.annotateLogs({ outboxId: id })),
    finish: (lease, sent, now) =>
      transition(
        "finish",
        held(lease),
        {
          status: "sent",
          claimedAt: null,
          providerMessageId: sent.providerMessageId,
          providerThreadId: sent.providerThreadId,
        },
        now
      ).pipe(Effect.annotateLogs({ outboxId: lease.id })),
    fail: (lease, failure, now) =>
      sealed
        .seal(MailOutbox, [
          { id: lease.id, accountId: lease.accountId, lastError: failure },
        ])
        .pipe(
          Effect.flatMap(([row]) =>
            transition(
              "fail",
              held(lease),
              {
                status: "failed",
                claimedAt: null,
                lastError: row?.lastError,
              },
              now
            )
          ),
          Effect.annotateLogs({ outboxId: lease.id })
        ),
    release: (lease, sendAt, now) =>
      transition(
        "release",
        held(lease),
        { status: "scheduled", claimedAt: null, sendAt },
        now
      ).pipe(Effect.annotateLogs({ outboxId: lease.id })),
    markSettled: (id, now) =>
      query("markSettled", () =>
        db
          .update(mailOutbox)
          .set({ settledAt: now })
          .where(and(eq(mailOutbox.id, id), isNull(mailOutbox.settledAt)))
      ).pipe(Effect.asVoid, Effect.annotateLogs({ outboxId: id })),
  } satisfies Pick<
    OutboxRepositoryShape,
    | "insert"
    | "claim"
    | "cancel"
    | "reschedule"
    | "finish"
    | "fail"
    | "release"
    | "markSettled"
  >;
});
