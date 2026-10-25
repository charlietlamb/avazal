import { lookupMatch, termsMatch } from "@avazal/crypto/blind-sql";
import type { Keyring } from "@avazal/crypto/keyring";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { parseSearchQuery } from "@avazal/crypto/search-query";
import { Database } from "@avazal/db/client";
import {
  gmailSyncRow,
  googleSyncState,
  mailAccount,
  mailEvent,
  mailMessage,
  mailMessageBody,
  mailOutbox,
  mailThread,
} from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import type { ThreadAction } from "@avazal/schema/mail-ai";
import { OutboxId, SendFailure } from "@avazal/schema/outbox";
import { parseAddressList } from "@avazal/schema/recipient";
import {
  and,
  asc,
  desc,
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
import { mailKeyring } from "./mail-keys";
import {
  accountsWithUnpushed,
  dropChanges,
  markPushed,
  type PendingChange,
  prunePushed,
  unpushedChanges,
  withLocalIntent,
} from "./pending-changes";
import {
  addressTag,
  bodyCells,
  messageCells,
  messageRowId,
  outboxCells,
  threadCells,
  threadRowId,
} from "./sealed-rows";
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

export interface FetchedBody {
  readonly attachments: readonly ReceivedFile[];
  readonly deliveryReport: boolean;
  readonly html: string | null;
  readonly messageId: MailMessageId;
  readonly text: string;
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
    bodies: readonly FetchedBody[],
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

const bytes = (value: Uint8Array) =>
  Buffer.from(value.buffer, value.byteOffset, value.length);

const latestOfThreads = (tx: Tx, threadIds: readonly string[]) =>
  tx
    .selectDistinctOn([mailMessage.threadId], {
      threadId: mailMessage.threadId,
      accountId: mailThread.accountId,
      providerThreadId: mailThread.providerThreadId,
      threadSubject: mailThread.subject,
      threadSnippet: mailThread.snippet,
      lastMessageAt: mailThread.lastMessageAt,
      providerMessageId: mailMessage.providerMessageId,
      subject: mailMessage.subject,
      snippet: mailMessage.snippet,
      internalDate: mailMessage.internalDate,
    })
    .from(mailMessage)
    .innerJoin(mailThread, eq(mailThread.id, mailMessage.threadId))
    .where(inArray(mailMessage.threadId, [...threadIds]))
    .orderBy(
      mailMessage.threadId,
      sql`'DRAFT' = ANY(${mailMessage.providerLabels})`,
      desc(mailMessage.internalDate)
    );

type LatestOfThread = Awaited<ReturnType<typeof latestOfThreads>>[number];

const refreshedThread = (keys: ScopeKeys, row: LatestOfThread) => {
  const latest = messageCells.openSome(keys, messageRowId(row), {
    subject: row.subject,
    snippet: row.snippet,
  });
  const current = threadCells.open(keys, threadRowId(row), {
    subject: row.threadSubject,
    snippet: row.threadSnippet,
  });
  const unchanged =
    latest.subject === current.subject &&
    latest.snippet === current.snippet &&
    row.internalDate.getTime() === row.lastMessageAt.getTime();
  return unchanged
    ? []
    : [
        {
          id: row.threadId,
          lastMessageAt: row.internalDate,
          ...threadCells.seal(keys, threadRowId(row), latest),
        },
      ];
};

const refreshThreads = async (
  tx: Tx,
  keys: ScopeKeys,
  threadIds: readonly string[]
) => {
  if (threadIds.length === 0) {
    return;
  }
  const updates = (await latestOfThreads(tx, threadIds)).flatMap((row) =>
    refreshedThread(keys, row)
  );
  if (updates.length > 0) {
    await tx.execute(sql`
      UPDATE ${mailThread} SET
        subject = latest.subject,
        snippet = latest.snippet,
        last_message_at = latest.last_message_at
      FROM (VALUES ${sql.join(
        updates.map(
          (update) =>
            sql`(${update.id}, ${bytes(update.subject)}::bytea, ${bytes(update.snippet)}::bytea, ${update.lastMessageAt.toISOString()}::timestamptz)`
        ),
        sql`, `
      )}) AS latest(id, subject, snippet, last_message_at)
      WHERE ${mailThread.id} = latest.id
    `);
  }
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

const ANY_QUERY = parseSearchQuery("");
const KNOWN_CANDIDATES = 20;

const FailedOutboxEvent = Schema.Struct({
  _tag: Schema.Literal("outbox.updated"),
  outboxId: OutboxId,
  status: Schema.Literal("failed"),
});
const failedOutboxEvent = Schema.decodeUnknownOption(FailedOutboxEvent);
const encodeFailure = Schema.encodeSync(SendFailure);

const listsAddress = (lists: readonly string[], address: string): boolean => {
  const wanted = address.toLowerCase();
  return lists.some((list) =>
    parseAddressList(list).some((entry) => entry.email === wanted)
  );
};

export const MailStoreLive: Layer.Layer<MailStore, never, Database | Keyring> =
  Layer.effect(
    MailStore,
    Effect.gen(function* () {
      const db = yield* Database;
      const keyring = yield* mailKeyring;

      const withOutboxErrors = (
        accountId: string,
        events: readonly StoredEvent[]
      ) => {
        const failed = events.flatMap((event) =>
          Option.toArray(failedOutboxEvent(event.payload))
        );
        if (failed.length === 0) {
          return Effect.succeed(events);
        }
        return Effect.flatMap(keyring.account(accountId), (keys) =>
          query(() =>
            db
              .select({ id: mailOutbox.id, lastError: mailOutbox.lastError })
              .from(mailOutbox)
              .where(
                and(
                  eq(mailOutbox.accountId, accountId),
                  inArray(
                    mailOutbox.id,
                    failed.map((event) => event.outboxId)
                  )
                )
              )
          ).pipe(
            Effect.map((rows) => {
              const errors = new Map(
                rows.map((row) => [
                  row.id,
                  outboxCells.openSome(keys, row.id, {
                    lastError: row.lastError,
                  }).lastError,
                ])
              );
              return events.map((event) =>
                Option.match(failedOutboxEvent(event.payload), {
                  onNone: () => event,
                  onSome: ({ outboxId }) => {
                    const error = errors.get(outboxId);
                    return error === undefined || error === null
                      ? event
                      : {
                          ...event,
                          payload: {
                            ...(event.payload as object),
                            error: encodeFailure(error),
                          },
                        };
                  },
                })
              );
            })
          )
        );
      };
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
        Effect.flatMap(keyring.account(account.accountId), (keys) =>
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
              const upserted: Awaited<
                ReturnType<typeof upsertMessages>
              >[number][] = [];
              for (let start = 0; start < headers.length; start += CHUNK) {
                upserted.push(
                  ...(await upsertMessages(
                    tx,
                    keys,
                    account,
                    headers.slice(start, start + CHUNK),
                    newIds.slice(start, start + CHUNK),
                    now,
                    batch.synced === "all"
                  ))
                );
              }
              const deleted: { id: string; threadId: string }[] = [];
              for (
                let start = 0;
                start < batch.deleted.length;
                start += CHUNK
              ) {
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
              await refreshThreads(tx, keys, [
                ...new Set(
                  [...upserted, ...deleted].map((row) => row.threadId)
                ),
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
          )
        ).pipe(
          Effect.withSpan("MailStore.applyChanges"),
          Effect.annotateLogs({ accountId: account.accountId })
        );

      const storeBodies = (
        account: AccountSyncState,
        bodies: readonly FetchedBody[],
        now: Date
      ) =>
        Effect.flatMap(keyring.account(account.accountId), (keys) =>
          query(() =>
            db.transaction(async (tx) => {
              if (bodies.length === 0) {
                return [];
              }
              await lockAccount(tx, account.accountId);
              const written = await tx
                .insert(mailMessageBody)
                .values(
                  bodies.map((body) => ({
                    messageId: body.messageId,
                    ...bodyCells.seal(keys, body.messageId, {
                      sealedText: body.text,
                      sealedHtml: body.html,
                      attachments: body.attachments,
                    }),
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
              return inserted.map(({ messageId }) =>
                toMailMessageId(messageId)
              );
            })
          )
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
            : Effect.flatMap(keyring.account(accountId), (keys) =>
                query(() =>
                  Promise.all(
                    addresses.map(async (address) => {
                      const rows = await db
                        .select({
                          accountId: mailMessage.accountId,
                          providerMessageId: mailMessage.providerMessageId,
                          fromAddress: mailMessage.fromAddress,
                          toAddress: mailMessage.toAddress,
                          ccAddress: mailMessage.ccAddress,
                        })
                        .from(mailMessage)
                        .where(
                          and(
                            eq(mailMessage.accountId, accountId),
                            lt(mailMessage.internalDate, before),
                            termsMatch(
                              keys,
                              mailMessage.searchTerms,
                              ANY_QUERY,
                              [addressTag(address)]
                            )
                          )
                        )
                        .limit(KNOWN_CANDIDATES);
                      const known = rows.some((row) => {
                        const opened = messageCells.openSome(
                          keys,
                          messageRowId(row),
                          {
                            fromAddress: row.fromAddress,
                            toAddress: row.toAddress,
                            ccAddress: row.ccAddress,
                          }
                        );
                        return listsAddress(
                          [
                            opened.fromAddress,
                            opened.toAddress,
                            opened.ccAddress,
                          ],
                          address
                        );
                      });
                      return known ? [address] : [];
                    })
                  )
                )
              ).pipe(
                Effect.map((found) => new Set(found.flat())),
                Effect.withSpan("MailStore.knownAddresses"),
                Effect.annotateLogs({ accountId })
              ),
        sentAddressesSince: (accountId, since) =>
          Effect.flatMap(keyring.account(accountId), (keys) =>
            query(() =>
              db
                .select({
                  accountId: mailMessage.accountId,
                  providerMessageId: mailMessage.providerMessageId,
                  toAddress: mailMessage.toAddress,
                  ccAddress: mailMessage.ccAddress,
                })
                .from(mailMessage)
                .where(
                  and(
                    eq(mailMessage.accountId, accountId),
                    sql`'SENT' = ANY(${mailMessage.providerLabels})`,
                    gte(mailMessage.internalDate, since)
                  )
                )
            ).pipe(
              Effect.map((rows) =>
                rows.map((row) => {
                  const opened = messageCells.openSome(
                    keys,
                    messageRowId(row),
                    {
                      toAddress: row.toAddress,
                      ccAddress: row.ccAddress,
                    }
                  );
                  return { to: opened.toAddress, cc: opened.ccAddress };
                })
              )
            )
          ).pipe(
            Effect.withSpan("MailStore.sentAddressesSince"),
            Effect.annotateLogs({ accountId })
          ),
        messageByRfc822Id: (accountId, rfc822MessageId) =>
          Effect.flatMap(keyring.account(accountId), (keys) =>
            query(() =>
              db
                .select({ id: mailMessage.id })
                .from(mailMessage)
                .where(
                  and(
                    eq(mailMessage.accountId, accountId),
                    lookupMatch(keys, mailMessage.rfc822Lookup, rfc822MessageId)
                  )
                )
                .orderBy(asc(mailMessage.internalDate))
                .limit(1)
            )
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
                  inArray(mailMessage.providerMessageId, [
                    ...providerMessageIds,
                  ]),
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
              .where(
                and(gmailSyncRow(accountId), isNull(googleSyncState.cursor))
              )
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("MailStore.initCursor"),
            Effect.annotateLogs({ accountId })
          ),
        applyThreadAction: (viewer, threadId, action, now) =>
          query(() =>
            applyThreadAction(db, viewer, threadId, action, now)
          ).pipe(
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
                and(
                  eq(mailEvent.accountId, accountId),
                  gt(mailEvent.seq, after)
                )
              )
              .orderBy(asc(mailEvent.seq))
              .limit(limit);
          }).pipe(
            Effect.flatMap((events) =>
              events === undefined
                ? Effect.succeed(undefined)
                : withOutboxErrors(accountId, events)
            ),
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
