import type { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import {
  type ScopedKeyring,
  scopedKeyring,
} from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import {
  OutboxId,
  type OutboxSource,
  OutboxStatus,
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
import { type MailAccountId, toMailAccountId } from "../domain/account";
import type { MailEvent } from "../domain/events";
import { OutboxEntry } from "../domain/outbox";
import type { OutgoingEmail } from "../domain/outgoing";
import type { SentMessage } from "../ports/mail-provider";
import { appendEvents, type Tx } from "./events";
import { outboxCells } from "./sealed-rows";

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
  readonly accountId: MailAccountId;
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

type OutboxRow = typeof mailOutbox.$inferSelect;

const decodeEntry = Schema.decodeUnknownSync(OutboxEntry);
const decodeId = Schema.decodeUnknownSync(OutboxId);
const decodeStatus = Schema.decodeUnknownSync(OutboxStatus);

const entryOf = (keys: ScopeKeys, row: OutboxRow): OutboxEntry =>
  decodeEntry({
    ...row,
    ...outboxCells.open(keys, row.id, {
      message: row.message,
      lastError: row.lastError,
    }),
  });

const openEntries = (keyring: ScopedKeyring, rows: readonly OutboxRow[]) =>
  Effect.map(keyring.many(rows.map((row) => row.accountId)), (keys) =>
    rows.map((row) => entryOf(keys.of(row.accountId), row))
  );

const openFirst = (keyring: ScopedKeyring, rows: readonly OutboxRow[]) =>
  Effect.map(openEntries(keyring, rows.slice(0, 1)), (entries) =>
    Option.fromNullable(entries[0])
  );

const updatedEvent = (row: OutboxRow): MailEvent => ({
  _tag: "outbox.updated",
  accountId: toMailAccountId(row.accountId),
  outboxId: decodeId(row.id),
  status: decodeStatus(row.status),
  sendAt: row.sendAt,
  attempts: row.attempts,
});

const recordUpdate = async (tx: Tx, row: OutboxRow, now: Date) => {
  await appendEvents(
    tx,
    {
      accountId: toMailAccountId(row.accountId),
      organizationId: row.organizationId,
    },
    [updatedEvent(row)],
    now
  );
  return row;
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

export const OutboxRepositoryLive: Layer.Layer<
  OutboxRepository,
  never,
  Database | Keyring
> = Layer.effect(
  OutboxRepository,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(mailScope);
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`OutboxRepository.${name}`));
    const many = (name: string, run: () => Promise<readonly OutboxRow[]>) =>
      Effect.flatMap(query(name, run), (rows) => openEntries(keyring, rows));
    const first = (name: string, run: () => Promise<readonly OutboxRow[]>) =>
      Effect.flatMap(query(name, run), (rows) => openFirst(keyring, rows));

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
          return Promise.all(updated.map((row) => recordUpdate(tx, row, now)));
        })
      );

    return OutboxRepository.of({
      insert: (entry) =>
        Effect.flatMap(keyring.one(entry.accountId), (keys) =>
          first("insert", () =>
            db.transaction(async (tx) => {
              const rows = await tx
                .insert(mailOutbox)
                .values({
                  id: entry.id,
                  organizationId: entry.organizationId,
                  userId: entry.userId,
                  accountId: entry.accountId,
                  source: entry.source,
                  sourceId: entry.sourceId,
                  ...outboxCells.seal(keys, entry.id, {
                    message: entry.message,
                    lastError: null,
                  }),
                  messageId: entry.message.messageId,
                  status: "scheduled",
                  sendAt: entry.sendAt,
                  createdAt: entry.now,
                  updatedAt: entry.now,
                })
                .returning();
              return Promise.all(
                rows.map((row) => recordUpdate(tx, row, entry.now))
              );
            })
          )
        ).pipe(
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
        Effect.flatMap(keyring.one(lease.accountId), (keys) =>
          transition(
            "fail",
            held(lease),
            {
              status: "failed",
              claimedAt: null,
              ...outboxCells.sealSome(keys, lease.id, { lastError: failure }),
            },
            now
          )
        ).pipe(Effect.annotateLogs({ outboxId: lease.id })),
      release: (lease, sendAt, now) =>
        transition(
          "release",
          held(lease),
          { status: "scheduled", claimedAt: null, sendAt },
          now
        ).pipe(Effect.annotateLogs({ outboxId: lease.id })),
      findSent: (owner, providerMessageId) =>
        first("findSent", () =>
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
        ).pipe(Effect.annotateLogs({ organizationId: owner.organizationId })),
      get: (id) =>
        first("get", () =>
          db.select().from(mailOutbox).where(eq(mailOutbox.id, id))
        ).pipe(Effect.annotateLogs({ outboxId: id })),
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
        many("liveSince", () =>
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
        ).pipe(Effect.annotateLogs({ accountId })),
      byMessageId: (messageId) =>
        first("byMessageId", () =>
          db
            .select()
            .from(mailOutbox)
            .where(eq(mailOutbox.messageId, messageId))
        ),
      listScheduled: (owner) =>
        many("listScheduled", () =>
          db
            .select()
            .from(mailOutbox)
            .where(and(ownedBy(owner), eq(mailOutbox.status, "scheduled")))
            .orderBy(asc(mailOutbox.sendAt), asc(mailOutbox.id))
        ).pipe(Effect.annotateLogs({ organizationId: owner.organizationId })),
      markSettled: (id, now) =>
        query("markSettled", () =>
          db
            .update(mailOutbox)
            .set({ settledAt: now })
            .where(and(eq(mailOutbox.id, id), isNull(mailOutbox.settledAt)))
        ).pipe(Effect.asVoid, Effect.annotateLogs({ outboxId: id })),
      unsettled: (updatedBefore, limit) =>
        many("unsettled", () =>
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
        ),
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
