import { Database } from "@avazal/db/client";
import { gmailSyncRow, googleSyncState, mailAccount } from "@avazal/db/schema";
import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import {
  type MailAccountId,
  MailAccountStatus,
  SYNCING_STATUSES,
  toMailAccountId,
} from "../domain/account";
import { SyncCursor } from "../domain/cursor";
import type { MailStoreShape } from "./mail-store";

const decodeStatus = Schema.decodeUnknownSync(MailAccountStatus);
const decodeCursor = Schema.decodeUnknownSync(SyncCursor);
export const encodeCursor = Schema.encodeSync(SyncCursor);

const BACKFILLING_STATUSES = ["Connecting", "Backfilling", "Degraded"] as const;

export const laterCursor = (stored: unknown, next: SyncCursor) => {
  if (stored === null || stored === undefined) {
    return next;
  }
  const current = decodeCursor(stored);
  return next.historyId > current.historyId ? next : current;
};

const accountIds = (rows: readonly { readonly id: string }[]) =>
  rows.map((row) => toMailAccountId(row.id));

export const makeSyncState = Effect.gen(function* () {
  const db = yield* Database;

  const accountsWhere = (where: ReturnType<typeof and>) =>
    Effect.promise(() =>
      db
        .select({ id: mailAccount.id })
        .from(mailAccount)
        .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
        .where(where)
    ).pipe(Effect.map(accountIds));

  const updateState = (
    accountId: MailAccountId,
    values: Partial<typeof googleSyncState.$inferInsert>,
    name: string
  ) =>
    Effect.promise(() =>
      db.update(googleSyncState).set(values).where(gmailSyncRow(accountId))
    ).pipe(
      Effect.asVoid,
      Effect.withSpan(`MailStore.${name}`),
      Effect.annotateLogs({ accountId })
    );

  return {
    load: (accountId) =>
      Effect.promise(() =>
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
      ),
    initCursor: (accountId, cursor, now) =>
      Effect.promise(() =>
        db
          .update(googleSyncState)
          .set({ cursor: encodeCursor(cursor), updatedAt: now })
          .where(and(gmailSyncRow(accountId), isNull(googleSyncState.cursor)))
      ).pipe(
        Effect.asVoid,
        Effect.withSpan("MailStore.initCursor"),
        Effect.annotateLogs({ accountId })
      ),
    setBackfill: (accountId, progress, now) =>
      updateState(
        accountId,
        {
          backfillPageToken: progress.pageToken,
          backfillCompletedAt: progress.completed ? now : null,
          backfillProgressAt: now,
          updatedAt: now,
        },
        "setBackfill"
      ),
    setWatchExpiry: (accountId, expiresAt, now) =>
      updateState(
        accountId,
        { watchExpiresAt: expiresAt, updatedAt: now },
        "setWatchExpiry"
      ),
    backfillPageToken: (accountId) =>
      Effect.promise(() =>
        db
          .select({ token: googleSyncState.backfillPageToken })
          .from(googleSyncState)
          .where(gmailSyncRow(accountId))
      ).pipe(
        Effect.map(([row]) => row?.token ?? null),
        Effect.withSpan("MailStore.backfillPageToken"),
        Effect.annotateLogs({ accountId })
      ),
    watchesDueBefore: (before) =>
      accountsWhere(
        and(
          inArray(mailAccount.status, [...SYNCING_STATUSES]),
          or(
            isNull(googleSyncState.watchExpiresAt),
            lt(googleSyncState.watchExpiresAt, before)
          )
        )
      ).pipe(Effect.withSpan("MailStore.watchesDueBefore")),
    syncableAccounts: () =>
      accountsWhere(
        and(
          inArray(mailAccount.status, [...SYNCING_STATUSES]),
          isNotNull(googleSyncState.cursor)
        )
      ).pipe(Effect.withSpan("MailStore.syncableAccounts")),
    stalledBackfills: (idleSince) =>
      accountsWhere(
        and(
          inArray(mailAccount.status, [...BACKFILLING_STATUSES]),
          isNull(googleSyncState.backfillCompletedAt),
          lt(
            sql`COALESCE(${googleSyncState.backfillProgressAt}, ${mailAccount.updatedAt})`,
            idleSince
          )
        )
      ).pipe(Effect.withSpan("MailStore.stalledBackfills")),
  } satisfies Pick<
    MailStoreShape,
    | "load"
    | "initCursor"
    | "setBackfill"
    | "setWatchExpiry"
    | "backfillPageToken"
    | "watchesDueBefore"
    | "syncableAccounts"
    | "stalledBackfills"
  >;
});
