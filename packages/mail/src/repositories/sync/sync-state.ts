import { Database } from "@avazal/db/client";
import { mailAccount, account as oauthAccount } from "@avazal/db/schema";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import { hasGmailSyncScope } from "@avazal/schema/providers/capability";
import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { Effect, Schema } from "effect";
import { BACKFILLING_STATUSES, SYNCING_STATUSES } from "../../domain/account";
import { cursorAfter, SyncCursor } from "../../domain/cursor";
import type { MailStoreShape } from "../mail-store";
import { statusOf } from "./events";
import { gmailGrant } from "./gmail-grant";

const decodeCursor = Schema.decodeUnknownSync(SyncCursor);
export const encodeCursor = Schema.encodeSync(SyncCursor);

export const cursorAdvances = (stored: unknown, next: SyncCursor) =>
  cursorAfter(
    next,
    stored === null || stored === undefined ? undefined : decodeCursor(stored)
  );

const accountIds = (rows: readonly { readonly id: string }[]) =>
  rows.map((row) => toMailAccountId(row.id));

export const makeSyncState = Effect.gen(function* () {
  const db = yield* Database;

  const accountsWhere = (where: ReturnType<typeof and>) =>
    Effect.promise(() =>
      db.select({ id: mailAccount.id }).from(mailAccount).where(where)
    ).pipe(Effect.map(accountIds));

  const updateState = (
    accountId: MailAccountId,
    values: PgUpdateSetSource<typeof mailAccount>,
    name: string
  ) =>
    Effect.promise(() =>
      db.update(mailAccount).set(values).where(eq(mailAccount.id, accountId))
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
            authAccountId: mailAccount.authAccountId,
            gmailGrantGeneration: oauthAccount.gmailGrantGeneration,
            grantScope: oauthAccount.scope,
            mailboxScope: mailAccount.scope,
            updatedAt: mailAccount.updatedAt,
            status: mailAccount.status,
            statusReason: mailAccount.statusReason,
            cursor: mailAccount.syncCursor,
            backfillCompletedAt: mailAccount.backfillCompletedAt,
          })
          .from(mailAccount)
          .leftJoin(oauthAccount, gmailGrant)
          .where(eq(mailAccount.id, accountId))
      ).pipe(
        Effect.map(([row]) =>
          row
            ? {
                accountId,
                authAccountId: row.authAccountId,
                gmailGrantGeneration: row.gmailGrantGeneration,
                gmailGrantMissing:
                  row.grantScope !== null &&
                  row.mailboxScope !== null &&
                  !hasGmailSyncScope(row.grantScope) &&
                  !hasGmailSyncScope(row.mailboxScope),
                updatedAt: row.updatedAt,
                organizationId: row.organizationId,
                status: statusOf(row),
                cursor:
                  row.cursor === null ? undefined : decodeCursor(row.cursor),
                backfillCompleted: row.backfillCompletedAt !== null,
              }
            : undefined
        ),
        Effect.withSpan("MailStore.load"),
        Effect.annotateLogs({ accountId })
      ),
    initCursor: (accountId, cursor) =>
      Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ syncCursor: encodeCursor(cursor) })
          .where(
            and(eq(mailAccount.id, accountId), isNull(mailAccount.syncCursor))
          )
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
          ...(progress.completed
            ? {
                backfillCompletedAt: sql`coalesce(${mailAccount.backfillCompletedAt}, ${now})`,
              }
            : {}),
          backfillProgressAt: now,
        },
        "setBackfill"
      ),
    setWatchExpiry: (accountId, expiresAt) =>
      updateState(accountId, { watchExpiresAt: expiresAt }, "setWatchExpiry"),
    backfillPageToken: (accountId) =>
      Effect.promise(() =>
        db
          .select({ token: mailAccount.backfillPageToken })
          .from(mailAccount)
          .where(eq(mailAccount.id, accountId))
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
            isNull(mailAccount.watchExpiresAt),
            lt(mailAccount.watchExpiresAt, before)
          )
        )
      ).pipe(Effect.withSpan("MailStore.watchesDueBefore")),
    syncableAccounts: () =>
      accountsWhere(
        and(
          inArray(mailAccount.status, [...SYNCING_STATUSES]),
          isNotNull(mailAccount.syncCursor)
        )
      ).pipe(Effect.withSpan("MailStore.syncableAccounts")),
    stalledBackfills: (idleSince) =>
      accountsWhere(
        and(
          inArray(mailAccount.status, [...BACKFILLING_STATUSES]),
          isNull(mailAccount.backfillCompletedAt),
          lt(
            sql`COALESCE(${mailAccount.backfillProgressAt}, ${mailAccount.updatedAt})`,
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
