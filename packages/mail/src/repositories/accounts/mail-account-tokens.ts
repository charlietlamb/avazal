import { Database } from "@avazal/db/client";
import { account, mailAccount } from "@avazal/db/schema";
import { eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { statusOf } from "../sync/events";
import type { MailAccountsShape } from "./mail-accounts";

export const makeMailAccountTokens = Effect.gen(function* () {
  const db = yield* Database;
  return {
    tokenSubject: (accountId) =>
      Effect.promise(() =>
        db
          .select({
            userId: mailAccount.userId,
            providerId: account.providerId,
            providerAccountId: account.accountId,
            status: mailAccount.status,
            statusReason: mailAccount.statusReason,
            tokenFailures: mailAccount.tokenFailures,
            tokenFailingSince: mailAccount.tokenFailingSince,
          })
          .from(mailAccount)
          .innerJoin(account, eq(account.id, mailAccount.authAccountId))
          .where(eq(mailAccount.id, accountId))
      ).pipe(
        Effect.map(([row]) =>
          row
            ? {
                accountId,
                userId: row.userId,
                providerId: row.providerId,
                providerAccountId: row.providerAccountId,
                status: statusOf(row),
                tokenFailures: row.tokenFailures,
                tokenFailingSince: row.tokenFailingSince,
              }
            : undefined
        ),
        Effect.withSpan("MailAccounts.tokenSubject"),
        Effect.annotateLogs({ accountId })
      ),
    recordTokenFailure: (accountId, now) =>
      Effect.promise(() =>
        db
          .update(mailAccount)
          .set({
            tokenFailures: sql`${mailAccount.tokenFailures} + 1`,
            tokenFailingSince: sql`COALESCE(${mailAccount.tokenFailingSince}, ${now})`,
          })
          .where(eq(mailAccount.id, accountId))
          .returning({
            failures: mailAccount.tokenFailures,
            since: mailAccount.tokenFailingSince,
          })
      ).pipe(
        Effect.map(([row]) => ({
          failures: row?.failures ?? 1,
          since: row?.since ?? now,
        })),
        Effect.withSpan("MailAccounts.recordTokenFailure"),
        Effect.annotateLogs({ accountId })
      ),
    clearTokenFailures: (accountId) =>
      Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ tokenFailures: 0, tokenFailingSince: null })
          .where(eq(mailAccount.id, accountId))
      ).pipe(
        Effect.asVoid,
        Effect.withSpan("MailAccounts.clearTokenFailures"),
        Effect.annotateLogs({ accountId })
      ),
  } satisfies Pick<
    MailAccountsShape,
    "tokenSubject" | "recordTokenFailure" | "clearTokenFailures"
  >;
});
