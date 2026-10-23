import { Database } from "@avazal/db/client";
import {
  gmailSyncRow,
  googleSyncState,
  mailAccount,
  mailEvent,
  mailMessage,
  mailMessageBody,
  mailThread,
} from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import type { ThreadAction } from "@avazal/schema/mail-ai";
import { parseAddressList } from "@avazal/schema/recipient";
import {
  and,
  asc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import {
  type MailAccountId,
  MailAccountStatus,
  SYNCING_STATUSES,
  toMailAccountId,
} from "../domain/account";
import { SyncCursor } from "../domain/cursor";
import {
  type MailEvent,
  type MailMessageId,
  toMailMessageId,
} from "../domain/events";
import type { ProviderMessage, ReceivedFile } from "../ports/mail-provider";
import { appendEvents, lockAccount, type Tx } from "./events";
import {
  accountsWithUnpushed,
  dropChanges,
  markPushed,
  type PendingChange,
  prunePushed,
  unpushedChanges,
  withLocalIntent,
} from "./pending-changes";
import { type AppliedAction, applyThreadAction } from "./thread-actions";
import { upsertMessages } from "./upsert-messages";
import { viewerAccountIds } from "./viewer";

export interface AccountSyncState {
  readonly accountId: MailAccountId;
  readonly backfillCompleted: boolean;
  readonly cursor: SyncCursor | undefined;
  readonly organizationId: string;
  readonly status: MailAccountStatus;
}

export type SyncedEvents = "all" | "imported" | "none";

export interface StoredEvent {
  readonly createdAt: Date;
  readonly payload: unknown;
  readonly seq: number;
  readonly type: string;
}

export interface ChangeBatch {
  readonly cursor: SyncCursor | undefined;
  readonly deleted: readonly string[];
  readonly headers: readonly ProviderMessage[];
  readonly synced: SyncedEvents;
}

const batchEvents = (
  accountId: MailAccountId,
  synced: SyncedEvents,
  upserted: readonly {
    readonly id: MailMessageId;
    readonly changed: boolean;
  }[],
  deleted: readonly { readonly id: string }[]
): readonly MailEvent[] => {
  if (synced === "none") {
    return [];
  }
  if (synced === "imported") {
    return upserted.length === 0
      ? []
      : [{ _tag: "mailbox.imported", accountId, count: upserted.length }];
  }
  return [
    ...upserted
      .filter(({ changed }) => changed)
      .map(({ id }) => ({
        _tag: "message.synced" as const,
        accountId,
        messageId: id,
      })),
    ...deleted.map(({ id }) => ({
      _tag: "message.deleted" as const,
      accountId,
      messageId: toMailMessageId(id),
    })),
  ];
};

export interface StoredMessageRef {
  readonly id: MailMessageId;
  readonly providerMessageId: string;
}

export const BODY_FORMAT = 3;

export interface StaleBody {
  readonly accountId: MailAccountId;
  readonly messageId: MailMessageId;
}

export interface SealedBody {
  readonly attachments: readonly ReceivedFile[];
  readonly deliveryReport: boolean;
  readonly messageId: MailMessageId;
  readonly sealedHtml: string | null;
  readonly sealedText: string;
}

export interface MailStoreShape {
  readonly accountsWithUnpushed: (
    requestedBefore: Date
  ) => Effect.Effect<readonly MailAccountId[]>;
  readonly applyChanges: (
    account: AccountSyncState,
    batch: ChangeBatch,
    newIds: readonly { threadId: string; messageId: MailMessageId }[],
    now: Date
  ) => Effect.Effect<readonly StoredMessageRef[]>;
  readonly applyThreadAction: (
    viewer: Session,
    threadId: string,
    action: ThreadAction,
    now: Date
  ) => Effect.Effect<AppliedAction | undefined>;
  readonly backfillPageToken: (
    accountId: MailAccountId
  ) => Effect.Effect<string | null>;
  readonly clearPendingBodies: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[]
  ) => Effect.Effect<void>;
  readonly dropChanges: (
    account: AccountSyncState,
    changes: readonly PendingChange[],
    now: Date
  ) => Effect.Effect<void>;
  readonly eventsAfter: (
    viewer: Session,
    accountId: string,
    after: number,
    limit: number
  ) => Effect.Effect<readonly StoredEvent[] | undefined>;
  readonly initCursor: (
    accountId: MailAccountId,
    cursor: SyncCursor,
    now: Date
  ) => Effect.Effect<void>;
  readonly knownAddresses: (
    accountId: MailAccountId,
    addresses: readonly string[],
    before: Date
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly load: (
    accountId: MailAccountId
  ) => Effect.Effect<AccountSyncState | undefined>;
  readonly markPushed: (
    changes: readonly PendingChange[],
    now: Date
  ) => Effect.Effect<void>;
  readonly messageByRfc822Id: (
    accountId: MailAccountId,
    rfc822MessageId: string
  ) => Effect.Effect<Option.Option<MailMessageId>>;
  readonly messageRef: (
    viewer: Session,
    messageId: string
  ) => Effect.Effect<
    Option.Option<{
      readonly accountId: MailAccountId;
      readonly providerMessageId: string;
    }>
  >;
  readonly pendingBodies: (
    accountId: MailAccountId,
    limit: number
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly providerIds: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[]
  ) => Effect.Effect<
    readonly { id: MailMessageId; providerMessageId: string }[]
  >;
  readonly prunePushed: (pushedBefore: Date) => Effect.Effect<void>;
  readonly recentProviderIds: (
    accountId: MailAccountId,
    after: Date
  ) => Effect.Effect<readonly string[]>;
  readonly sentAddressesSince: (
    accountId: MailAccountId,
    since: Date
  ) => Effect.Effect<readonly { to: string; cc: string }[]>;
  readonly setBackfill: (
    accountId: MailAccountId,
    progress: {
      readonly pageToken: string | null;
      readonly completed: boolean;
    },
    now: Date
  ) => Effect.Effect<void>;
  readonly setWatchExpiry: (
    accountId: MailAccountId,
    expiresAt: Date,
    now: Date
  ) => Effect.Effect<void>;
  readonly staleBodies: (
    viewer: Session,
    threadId: string
  ) => Effect.Effect<readonly StaleBody[]>;
  readonly stalledBackfills: (
    idleSince: Date
  ) => Effect.Effect<readonly MailAccountId[]>;
  readonly storeBodies: (
    account: AccountSyncState,
    bodies: readonly SealedBody[],
    now: Date
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly syncableAccounts: () => Effect.Effect<readonly MailAccountId[]>;
  readonly unpushedChanges: (
    accountId: MailAccountId,
    limit: number
  ) => Effect.Effect<readonly PendingChange[]>;
  readonly watchesDueBefore: (
    before: Date
  ) => Effect.Effect<readonly MailAccountId[]>;
  readonly withoutBodies: (
    accountId: MailAccountId,
    providerMessageIds: readonly string[]
  ) => Effect.Effect<readonly MailMessageId[]>;
}

export class MailStore extends Context.Tag("@avazal/mail/MailStore")<
  MailStore,
  MailStoreShape
>() {}

const CHUNK = 500;

const refreshThreads = async (tx: Tx, threadIds: readonly string[]) => {
  if (threadIds.length === 0) {
    return;
  }
  await tx.execute(sql`
    UPDATE ${mailThread} SET
      subject = latest.subject,
      snippet = latest.snippet,
      last_message_at = latest.internal_date
    FROM (
      SELECT DISTINCT ON (thread_id) thread_id, subject, snippet, internal_date
      FROM ${mailMessage}
      WHERE thread_id IN ${sql`(${sql.join(
        threadIds.map((id) => sql`${id}`),
        sql`, `
      )})`}
      ORDER BY thread_id, 'DRAFT' = ANY(provider_labels), internal_date DESC
    ) AS latest
    WHERE ${mailThread.id} = latest.thread_id
      AND (${mailThread.subject}, ${mailThread.snippet}, ${mailThread.lastMessageAt})
        IS DISTINCT FROM (latest.subject, latest.snippet, latest.internal_date)
  `);
  await tx
    .delete(mailThread)
    .where(
      and(
        inArray(mailThread.id, [...threadIds]),
        sql`NOT EXISTS (SELECT 1 FROM ${mailMessage} WHERE ${mailMessage.threadId} = ${mailThread.id})`
      )
    );
};

const decodeStatus = Schema.decodeUnknownSync(MailAccountStatus);
const decodeCursor = Schema.decodeUnknownSync(SyncCursor);
const encodeCursor = Schema.encodeSync(SyncCursor);

const laterCursor = (stored: unknown, next: SyncCursor) => {
  if (stored === null || stored === undefined) {
    return next;
  }
  const current = decodeCursor(stored);
  return next.historyId > current.historyId ? next : current;
};

export const MailStoreLive = Layer.effect(
  MailStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(run: () => Promise<A>) => Effect.promise(run);

    const load = (accountId: MailAccountId) =>
      query(() =>
        db
          .select({
            organizationId: mailAccount.organizationId,
            status: mailAccount.status,
            statusReason: mailAccount.statusReason,
            cursor: googleSyncState.cursor,
            backfillCompletedAt: googleSyncState.backfillCompletedAt,
          })
          .from(mailAccount)
          .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
          .where(eq(mailAccount.id, accountId))
      ).pipe(
        Effect.map(([row]) =>
          row
            ? {
                accountId,
                organizationId: row.organizationId,
                status: decodeStatus({
                  _tag: row.status,
                  reason: row.statusReason,
                }),
                cursor:
                  row.cursor === null ? undefined : decodeCursor(row.cursor),
                backfillCompleted: row.backfillCompletedAt !== null,
              }
            : undefined
        ),
        Effect.withSpan("MailStore.load"),
        Effect.annotateLogs({ accountId })
      );

    const applyChanges = (
      account: AccountSyncState,
      batch: ChangeBatch,
      newIds: readonly { threadId: string; messageId: MailMessageId }[],
      now: Date
    ) =>
      query(() =>
        db.transaction(async (tx) => {
          await lockAccount(tx, account.accountId);
          const [state] = await tx
            .select({ cursor: googleSyncState.cursor })
            .from(googleSyncState)
            .where(gmailSyncRow(account.accountId))
            .for("update");
          const headers = await withLocalIntent(
            tx,
            account.accountId,
            batch.headers,
            now
          );
          const upserted: Awaited<ReturnType<typeof upsertMessages>>[number][] =
            [];
          for (let start = 0; start < headers.length; start += CHUNK) {
            upserted.push(
              ...(await upsertMessages(
                tx,
                account,
                headers.slice(start, start + CHUNK),
                newIds.slice(start, start + CHUNK),
                now,
                batch.synced === "all"
              ))
            );
          }
          const deleted: { id: string; threadId: string }[] = [];
          for (let start = 0; start < batch.deleted.length; start += CHUNK) {
            deleted.push(
              ...(await tx
                .delete(mailMessage)
                .where(
                  and(
                    eq(mailMessage.accountId, account.accountId),
                    inArray(
                      mailMessage.providerMessageId,
                      batch.deleted.slice(start, start + CHUNK)
                    )
                  )
                )
                .returning({
                  id: mailMessage.id,
                  threadId: mailMessage.threadId,
                }))
            );
          }
          await refreshThreads(tx, [
            ...new Set([...upserted, ...deleted].map((row) => row.threadId)),
          ]);
          await appendEvents(
            tx,
            account,
            batchEvents(account.accountId, batch.synced, upserted, deleted),
            now
          );
          await tx
            .update(googleSyncState)
            .set({
              ...(batch.cursor
                ? {
                    cursor: encodeCursor(
                      laterCursor(state?.cursor, batch.cursor)
                    ),
                  }
                : {}),
              lastSyncedAt: now,
              updatedAt: now,
            })
            .where(gmailSyncRow(account.accountId));
          return upserted.map(({ id, providerMessageId }) => ({
            id,
            providerMessageId,
          }));
        })
      ).pipe(
        Effect.withSpan("MailStore.applyChanges"),
        Effect.annotateLogs({ accountId: account.accountId })
      );

    const storeBodies = (
      account: AccountSyncState,
      bodies: readonly SealedBody[],
      now: Date
    ) =>
      query(() =>
        db.transaction(async (tx) => {
          if (bodies.length === 0) {
            return [];
          }
          await lockAccount(tx, account.accountId);
          const written = await tx
            .insert(mailMessageBody)
            .values(
              bodies.map(({ deliveryReport: _, ...body }) => ({
                ...body,
                organizationId: account.organizationId,
                format: BODY_FORMAT,
                fetchedAt: now,
              }))
            )
            .onConflictDoUpdate({
              target: mailMessageBody.messageId,
              set: {
                sealedText: sql`excluded.sealed_text`,
                sealedHtml: sql`excluded.sealed_html`,
                attachments: sql`excluded.attachments`,
                format: sql`excluded.format`,
                fetchedAt: sql`excluded.fetched_at`,
              },
            })
            .returning({
              messageId: mailMessageBody.messageId,
              inserted: sql<boolean>`xmax = 0`,
            });
          const inserted = written.filter((row) => row.inserted);
          await tx
            .update(mailMessage)
            .set({ needsBody: false })
            .where(
              inArray(
                mailMessage.id,
                bodies.map((body) => body.messageId)
              )
            );
          const reports = bodies.filter((body) => body.deliveryReport);
          if (reports.length > 0) {
            await tx
              .update(mailMessage)
              .set({ deliveryReport: true })
              .where(
                inArray(
                  mailMessage.id,
                  reports.map((body) => body.messageId)
                )
              );
          }
          await appendEvents(
            tx,
            account,
            inserted.map(({ messageId }) => ({
              _tag: "message.ready" as const,
              accountId: account.accountId,
              messageId: toMailMessageId(messageId),
            })),
            now
          );
          return inserted.map(({ messageId }) => toMailMessageId(messageId));
        })
      ).pipe(
        Effect.withSpan("MailStore.storeBodies"),
        Effect.annotateLogs({ accountId: account.accountId })
      );

    return MailStore.of({
      load,
      applyChanges,
      storeBodies,
      knownAddresses: (accountId, addresses, before) =>
        addresses.length === 0
          ? Effect.succeed(new Set<string>())
          : query(() =>
              db
                .select({
                  from: mailMessage.fromAddress,
                  to: mailMessage.toAddress,
                  cc: mailMessage.ccAddress,
                })
                .from(mailMessage)
                .where(
                  and(
                    eq(mailMessage.accountId, accountId),
                    lt(mailMessage.internalDate, before),
                    sql`lower(${mailMessage.fromAddress} || ' ' || ${mailMessage.toAddress} || ' ' || ${mailMessage.ccAddress}) LIKE ANY(ARRAY[${sql.join(
                      addresses.map(
                        (address) => sql`${`%${address.toLowerCase()}%`}`
                      ),
                      sql`, `
                    )}])`
                  )
                )
            ).pipe(
              Effect.map((rows) => {
                const seen = new Set(
                  rows.flatMap((row) =>
                    [row.from, row.to, row.cc].flatMap((list) =>
                      parseAddressList(list).map((entry) => entry.email)
                    )
                  )
                );
                return new Set(
                  addresses.filter((address) => seen.has(address.toLowerCase()))
                );
              }),
              Effect.withSpan("MailStore.knownAddresses"),
              Effect.annotateLogs({ accountId })
            ),
      sentAddressesSince: (accountId, since) =>
        query(() =>
          db
            .select({ to: mailMessage.toAddress, cc: mailMessage.ccAddress })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                sql`'SENT' = ANY(${mailMessage.providerLabels})`,
                gte(mailMessage.internalDate, since)
              )
            )
        ).pipe(
          Effect.withSpan("MailStore.sentAddressesSince"),
          Effect.annotateLogs({ accountId })
        ),
      messageByRfc822Id: (accountId, rfc822MessageId) =>
        query(() =>
          db
            .select({ id: mailMessage.id })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                sql`${mailMessage.headers} ->> 'message-id' = ${rfc822MessageId}`
              )
            )
            .orderBy(asc(mailMessage.internalDate))
            .limit(1)
        ).pipe(
          Effect.map(([row]) =>
            Option.map(Option.fromNullable(row), ({ id }) =>
              toMailMessageId(id)
            )
          ),
          Effect.withSpan("MailStore.messageByRfc822Id"),
          Effect.annotateLogs({ accountId })
        ),
      messageRef: (viewer, messageId) =>
        query(() =>
          db
            .select({
              accountId: mailMessage.accountId,
              providerMessageId: mailMessage.providerMessageId,
            })
            .from(mailMessage)
            .where(
              and(
                inArray(mailMessage.accountId, viewerAccountIds(db, viewer)),
                eq(mailMessage.id, messageId)
              )
            )
            .limit(1)
        ).pipe(
          Effect.map(([row]) =>
            Option.fromNullable(row).pipe(
              Option.map((found) => ({
                accountId: found.accountId as MailAccountId,
                providerMessageId: found.providerMessageId,
              }))
            )
          ),
          Effect.withSpan("MailStore.messageRef"),
          Effect.annotateLogs({ messageId })
        ),
      providerIds: (accountId, messageIds) =>
        query(() =>
          db
            .select({
              id: mailMessage.id,
              providerMessageId: mailMessage.providerMessageId,
            })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                inArray(mailMessage.id, [...messageIds])
              )
            )
        ).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({ ...row, id: toMailMessageId(row.id) }))
          ),
          Effect.withSpan("MailStore.providerIds"),
          Effect.annotateLogs({ accountId })
        ),
      recentProviderIds: (accountId, after) =>
        query(() =>
          db
            .select({ providerMessageId: mailMessage.providerMessageId })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                gt(mailMessage.internalDate, after)
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => row.providerMessageId)),
          Effect.withSpan("MailStore.recentProviderIds"),
          Effect.annotateLogs({ accountId })
        ),
      pendingBodies: (accountId, limit) =>
        query(() =>
          db
            .select({ id: mailMessage.id })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                eq(mailMessage.needsBody, true)
              )
            )
            .orderBy(mailMessage.internalDate)
            .limit(limit)
        ).pipe(
          Effect.map((rows) => rows.map((row) => toMailMessageId(row.id))),
          Effect.withSpan("MailStore.pendingBodies"),
          Effect.annotateLogs({ accountId })
        ),
      clearPendingBodies: (accountId, messageIds) =>
        query(() =>
          db
            .update(mailMessage)
            .set({ needsBody: false })
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                inArray(mailMessage.id, [...messageIds])
              )
            )
        ).pipe(
          Effect.asVoid,
          Effect.withSpan("MailStore.clearPendingBodies"),
          Effect.annotateLogs({ accountId })
        ),
      staleBodies: (viewer, threadId) =>
        query(() =>
          db
            .select({
              accountId: mailMessage.accountId,
              messageId: mailMessage.id,
            })
            .from(mailMessage)
            .leftJoin(
              mailMessageBody,
              eq(mailMessageBody.messageId, mailMessage.id)
            )
            .where(
              and(
                inArray(mailMessage.accountId, viewerAccountIds(db, viewer)),
                eq(mailMessage.threadId, threadId),
                or(
                  isNull(mailMessageBody.messageId),
                  lt(mailMessageBody.format, BODY_FORMAT)
                )
              )
            )
        ).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              accountId: row.accountId as MailAccountId,
              messageId: row.messageId as MailMessageId,
            }))
          ),
          Effect.withSpan("MailStore.staleBodies"),
          Effect.annotateLogs({ threadId })
        ),
      withoutBodies: (accountId, providerMessageIds) =>
        query(() =>
          db
            .select({ id: mailMessage.id })
            .from(mailMessage)
            .leftJoin(
              mailMessageBody,
              eq(mailMessageBody.messageId, mailMessage.id)
            )
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                inArray(mailMessage.providerMessageId, [...providerMessageIds]),
                isNull(mailMessageBody.messageId)
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => toMailMessageId(row.id))),
          Effect.withSpan("MailStore.withoutBodies"),
          Effect.annotateLogs({ accountId })
        ),
      initCursor: (accountId, cursor, now) =>
        query(() =>
          db
            .update(googleSyncState)
            .set({ cursor: encodeCursor(cursor), updatedAt: now })
            .where(and(gmailSyncRow(accountId), isNull(googleSyncState.cursor)))
        ).pipe(
          Effect.asVoid,
          Effect.withSpan("MailStore.initCursor"),
          Effect.annotateLogs({ accountId })
        ),
      applyThreadAction: (viewer, threadId, action, now) =>
        query(() => applyThreadAction(db, viewer, threadId, action, now)).pipe(
          Effect.withSpan("MailStore.applyThreadAction"),
          Effect.annotateLogs({ threadId, action })
        ),
      unpushedChanges: (accountId, limit) =>
        query(() => unpushedChanges(db, accountId, limit)).pipe(
          Effect.withSpan("MailStore.unpushedChanges"),
          Effect.annotateLogs({ accountId })
        ),
      markPushed: (changes, now) =>
        query(() => markPushed(db, changes, now)).pipe(
          Effect.withSpan("MailStore.markPushed"),
          Effect.annotateLogs({ changes: changes.length })
        ),
      dropChanges: (account, changes, now) =>
        query(() => dropChanges(db, account, changes, now)).pipe(
          Effect.withSpan("MailStore.dropChanges"),
          Effect.annotateLogs({ changes: changes.length })
        ),
      accountsWithUnpushed: (requestedBefore) =>
        query(() => accountsWithUnpushed(db, requestedBefore)).pipe(
          Effect.withSpan("MailStore.accountsWithUnpushed")
        ),
      prunePushed: (pushedBefore) =>
        query(() => prunePushed(db, pushedBefore)).pipe(
          Effect.asVoid,
          Effect.withSpan("MailStore.prunePushed")
        ),
      setBackfill: (accountId, progress, now) =>
        query(() =>
          db
            .update(googleSyncState)
            .set({
              backfillPageToken: progress.pageToken,
              backfillCompletedAt: progress.completed ? now : null,
              backfillProgressAt: now,
              updatedAt: now,
            })
            .where(gmailSyncRow(accountId))
        ).pipe(
          Effect.asVoid,
          Effect.withSpan("MailStore.setBackfill"),
          Effect.annotateLogs({ accountId })
        ),
      eventsAfter: (viewer, accountId, after, limit) =>
        query(async () => {
          const [owner] = await db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .where(
              and(
                eq(mailAccount.id, accountId),
                eq(mailAccount.organizationId, viewer.organizationId),
                eq(mailAccount.userId, viewer.userId)
              )
            );
          if (!owner) {
            return;
          }
          return db
            .select({
              seq: mailEvent.seq,
              type: mailEvent.type,
              payload: mailEvent.payload,
              createdAt: mailEvent.createdAt,
            })
            .from(mailEvent)
            .where(
              and(eq(mailEvent.accountId, accountId), gt(mailEvent.seq, after))
            )
            .orderBy(asc(mailEvent.seq))
            .limit(limit);
        }).pipe(
          Effect.withSpan("MailStore.eventsAfter"),
          Effect.annotateLogs({ accountId })
        ),
      watchesDueBefore: (before) =>
        query(() =>
          db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
            .where(
              and(
                inArray(mailAccount.status, [...SYNCING_STATUSES]),
                or(
                  isNull(googleSyncState.watchExpiresAt),
                  lt(googleSyncState.watchExpiresAt, before)
                )
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => toMailAccountId(row.id))),
          Effect.withSpan("MailStore.watchesDueBefore")
        ),
      syncableAccounts: () =>
        query(() =>
          db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
            .where(
              and(
                inArray(mailAccount.status, [...SYNCING_STATUSES]),
                isNotNull(googleSyncState.cursor)
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => toMailAccountId(row.id))),
          Effect.withSpan("MailStore.syncableAccounts")
        ),
      backfillPageToken: (accountId) =>
        query(() =>
          db
            .select({ token: googleSyncState.backfillPageToken })
            .from(googleSyncState)
            .where(gmailSyncRow(accountId))
        ).pipe(
          Effect.map(([row]) => row?.token ?? null),
          Effect.withSpan("MailStore.backfillPageToken")
        ),
      stalledBackfills: (idleSince) =>
        query(() =>
          db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
            .where(
              and(
                inArray(mailAccount.status, [
                  "Connecting",
                  "Backfilling",
                  "Degraded",
                ]),
                isNull(googleSyncState.backfillCompletedAt),
                lt(
                  sql`COALESCE(${googleSyncState.backfillProgressAt}, ${mailAccount.updatedAt})`,
                  idleSince
                )
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => toMailAccountId(row.id))),
          Effect.withSpan("MailStore.stalledBackfills")
        ),
      setWatchExpiry: (accountId, expiresAt, now) =>
        query(() =>
          db
            .update(googleSyncState)
            .set({ watchExpiresAt: expiresAt, updatedAt: now })
            .where(gmailSyncRow(accountId))
        ).pipe(
          Effect.asVoid,
          Effect.withSpan("MailStore.setWatchExpiry"),
          Effect.annotateLogs({ accountId })
        ),
    });
  })
);
