import { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import {
  OutboxId,
  type OutboxSource,
  type SendFailure,
} from "@avazal/schema/outbox";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { Context, Effect, Layer, Option, Schema } from "effect";
import type { MailAccountId } from "../domain/account";
import type { MailEvent } from "../domain/events";
import { OutboxEntry } from "../domain/outbox";
import { OutgoingEmail } from "../domain/outgoing";
import type { SentMessage } from "../ports/mail-provider";
import { appendEvents, type Tx } from "./events";

export interface NewOutboxEntry {
  readonly accountId: MailAccountId;
  readonly id: OutboxId;
  readonly message: OutgoingEmail;
  readonly now: Date;
  readonly organizationId: string;
  readonly sendAt: Date;
  readonly source: OutboxSource;
  readonly sourceId: string;
  readonly userId: string;
}

export interface Lease {
  readonly claimedAt: Date;
  readonly id: OutboxId;
}

export interface OutboxRepositoryShape {
  readonly byMessageId: (
    messageId: string
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly cancel: (
    owner: Session,
    id: OutboxId,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly claim: (
    id: OutboxId,
    now: Date,
    leaseExpiredBefore: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly due: (
    now: Date,
    leaseExpiredBefore: Date,
    limit: number
  ) => Effect.Effect<readonly OutboxId[]>;
  readonly fail: (
    lease: Lease,
    failure: SendFailure,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly findSent: (
    owner: Session,
    providerMessageId: string
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly finish: (
    lease: Lease,
    sent: SentMessage,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly firstCreatedAt: (
    accountId: MailAccountId
  ) => Effect.Effect<Option.Option<Date>>;
  readonly get: (id: OutboxId) => Effect.Effect<Option.Option<OutboxEntry>>;

  readonly insert: (entry: NewOutboxEntry) => Effect.Effect<OutboxEntry>;
  readonly listScheduled: (
    owner: Session
  ) => Effect.Effect<readonly OutboxEntry[]>;
  readonly liveSince: (
    accountId: MailAccountId,
    since: Date
  ) => Effect.Effect<readonly OutboxEntry[]>;
  readonly markSettled: (id: OutboxId, now: Date) => Effect.Effect<void>;
  readonly release: (
    lease: Lease,
    sendAt: Date,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly reschedule: (
    owner: Session,
    id: OutboxId,
    sendAt: Date,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly unsettled: (
    updatedBefore: Date,
    limit: number
  ) => Effect.Effect<readonly OutboxEntry[]>;
}

export class OutboxRepository extends Context.Tag(
  "@avazal/mail/OutboxRepository"
)<OutboxRepository, OutboxRepositoryShape>() {}

const decodeEntry = Schema.decodeUnknownSync(OutboxEntry);
const decodeId = Schema.decodeUnknownSync(OutboxId);
const decodeEntries = (rows: readonly unknown[]) =>
  rows.map((row) => decodeEntry(row));
const firstEntry = (rows: readonly unknown[]) =>
  Option.map(Option.fromNullable(rows[0]), decodeEntry);
const encodeMessage = Schema.encodeSync(OutgoingEmail);

const updatedEvent = (entry: OutboxEntry): MailEvent => ({
  _tag: "outbox.updated",
  accountId: entry.accountId,
  outboxId: entry.id,
  status: entry.status,
  sendAt: entry.sendAt,
  attempts: entry.attempts,
  ...(entry.lastError === null ? {} : { error: entry.lastError }),
});

const recordUpdate = async (tx: Tx, entry: OutboxEntry, now: Date) => {
  await appendEvents(tx, entry, [updatedEvent(entry)], now);
  return entry;
};

const held = (lease: Lease) =>
  and(
    eq(mailOutbox.id, lease.id),
    eq(mailOutbox.status, "sending"),
    eq(mailOutbox.claimedAt, lease.claimedAt)
  );

const claimable = (now: Date, leaseExpiredBefore: Date) =>
  or(
    and(eq(mailOutbox.status, "scheduled"), lte(mailOutbox.sendAt, now)),
    and(
      eq(mailOutbox.status, "sending"),
      lt(mailOutbox.claimedAt, leaseExpiredBefore)
    )
  );

const ownedBy = (owner: Session) =>
  and(
    eq(mailOutbox.organizationId, owner.organizationId),
    eq(mailOutbox.userId, owner.userId)
  );

export const OutboxRepositoryLive = Layer.effect(
  OutboxRepository,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`OutboxRepository.${name}`));

    const transition = (
      name: string,
      where: SQL | undefined,
      set: PgUpdateSetSource<typeof mailOutbox>,
      now: Date
    ) =>
      query(name, () =>
        db.transaction(async (tx) => {
          const updated = firstEntry(
            await tx
              .update(mailOutbox)
              .set({ ...set, updatedAt: now })
              .where(where)
              .returning()
          );
          return Option.isSome(updated)
            ? Option.some(await recordUpdate(tx, updated.value, now))
            : updated;
        })
      );

    return OutboxRepository.of({
      insert: (entry) =>
        query("insert", () =>
          db.transaction(async (tx) => {
            const [row] = await tx
              .insert(mailOutbox)
              .values({
                id: entry.id,
                organizationId: entry.organizationId,
                userId: entry.userId,
                accountId: entry.accountId,
                source: entry.source,
                sourceId: entry.sourceId,
                message: encodeMessage(entry.message),
                messageId: entry.message.messageId,
                status: "scheduled",
                sendAt: entry.sendAt,
                createdAt: entry.now,
                updatedAt: entry.now,
              })
              .returning();
            return recordUpdate(tx, decodeEntry(row), entry.now);
          })
        ).pipe(Effect.annotateLogs({ outboxId: entry.id })),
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
        transition(
          "fail",
          held(lease),
          { status: "failed", claimedAt: null, lastError: failure },
          now
        ).pipe(Effect.annotateLogs({ outboxId: lease.id })),
      release: (lease, sendAt, now) =>
        transition(
          "release",
          held(lease),
          { status: "scheduled", claimedAt: null, sendAt },
          now
        ).pipe(Effect.annotateLogs({ outboxId: lease.id })),
      findSent: (owner, providerMessageId) =>
        query("findSent", () =>
          db
            .select()
            .from(mailOutbox)
            .where(
              and(
                ownedBy(owner),
                eq(mailOutbox.providerMessageId, providerMessageId),
                eq(mailOutbox.status, "sent")
              )
            )
            .limit(1)
        ).pipe(
          Effect.map(firstEntry),
          Effect.annotateLogs({ organizationId: owner.organizationId })
        ),
      get: (id) =>
        query("get", () =>
          db.select().from(mailOutbox).where(eq(mailOutbox.id, id))
        ).pipe(Effect.map(firstEntry), Effect.annotateLogs({ outboxId: id })),
      firstCreatedAt: (accountId) =>
        query("firstCreatedAt", () =>
          db
            .select({ createdAt: mailOutbox.createdAt })
            .from(mailOutbox)
            .where(eq(mailOutbox.accountId, accountId))
            .orderBy(asc(mailOutbox.createdAt))
            .limit(1)
        ).pipe(
          Effect.map(([row]) =>
            Option.map(Option.fromNullable(row), ({ createdAt }) => createdAt)
          )
        ),
      liveSince: (accountId, since) =>
        query("liveSince", () =>
          db
            .select()
            .from(mailOutbox)
            .where(
              and(
                eq(mailOutbox.accountId, accountId),
                inArray(mailOutbox.status, ["scheduled", "sending", "sent"]),
                gte(mailOutbox.sendAt, since)
              )
            )
            .orderBy(asc(mailOutbox.sendAt))
        ).pipe(Effect.map(decodeEntries), Effect.annotateLogs({ accountId })),
      byMessageId: (messageId) =>
        query("byMessageId", () =>
          db
            .select()
            .from(mailOutbox)
            .where(eq(mailOutbox.messageId, messageId))
        ).pipe(Effect.map(firstEntry)),
      listScheduled: (owner) =>
        query("listScheduled", () =>
          db
            .select()
            .from(mailOutbox)
            .where(and(ownedBy(owner), eq(mailOutbox.status, "scheduled")))
            .orderBy(asc(mailOutbox.sendAt), asc(mailOutbox.id))
        ).pipe(
          Effect.map(decodeEntries),
          Effect.annotateLogs({ organizationId: owner.organizationId })
        ),
      markSettled: (id, now) =>
        query("markSettled", () =>
          db
            .update(mailOutbox)
            .set({ settledAt: now })
            .where(and(eq(mailOutbox.id, id), isNull(mailOutbox.settledAt)))
        ).pipe(Effect.asVoid, Effect.annotateLogs({ outboxId: id })),
      unsettled: (updatedBefore, limit) =>
        query("unsettled", () =>
          db
            .select()
            .from(mailOutbox)
            .where(
              and(
                isNull(mailOutbox.settledAt),
                inArray(mailOutbox.status, ["sent", "failed", "cancelled"]),
                lt(mailOutbox.updatedAt, updatedBefore)
              )
            )
            .orderBy(asc(mailOutbox.updatedAt))
            .limit(limit)
        ).pipe(Effect.map(decodeEntries)),
      due: (now, leaseExpiredBefore, limit) =>
        query("due", () =>
          db
            .select({ id: mailOutbox.id })
            .from(mailOutbox)
            .where(claimable(now, leaseExpiredBefore))
            .orderBy(asc(mailOutbox.sendAt))
            .limit(limit)
        ).pipe(Effect.map((rows) => rows.map((row) => decodeId(row.id)))),
    });
  })
);
