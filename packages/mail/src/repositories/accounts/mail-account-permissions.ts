import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { and, desc, eq, gte, ne } from "drizzle-orm";
import { Effect } from "effect";
import { ownedBy } from "../viewer";
import type { MailAccountsShape } from "./mail-accounts";

export const makeMailAccountPermissions = Effect.gen(function* () {
  const db = yield* Database;
  return {
    requestPermission: (owner, accountId, now) =>
      Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ permissionRequestedAt: now })
          .where(
            and(
              accountId === undefined
                ? undefined
                : eq(mailAccount.id, accountId),
              ownedBy(owner),
              ne(mailAccount.status, "Disconnected")
            )
          )
          .returning({ id: mailAccount.id })
      ).pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.withSpan("MailAccounts.requestPermission"),
        Effect.annotateLogs({ accountId })
      ),
    pendingPermission: (userId, since) =>
      Effect.promise(() =>
        db
          .select({ id: mailAccount.id })
          .from(mailAccount)
          .where(
            and(
              eq(mailAccount.userId, userId),
              gte(mailAccount.permissionRequestedAt, since)
            )
          )
          .orderBy(desc(mailAccount.permissionRequestedAt))
          .limit(1)
      ).pipe(
        Effect.map(([row]) => (row ? toMailAccountId(row.id) : undefined)),
        Effect.withSpan("MailAccounts.pendingPermission"),
        Effect.annotateLogs({ userId })
      ),
    recordGrant: (accountId, scope) =>
      Effect.promise(() =>
        db.transaction(async (tx) => {
          const [granted] =
            scope === null
              ? await tx
                  .select({ userId: mailAccount.userId })
                  .from(mailAccount)
                  .where(eq(mailAccount.id, accountId))
              : await tx
                  .update(mailAccount)
                  .set({ scope })
                  .where(eq(mailAccount.id, accountId))
                  .returning({ userId: mailAccount.userId });
          if (granted) {
            await tx
              .update(mailAccount)
              .set({ permissionRequestedAt: null })
              .where(eq(mailAccount.userId, granted.userId));
          }
        })
      ).pipe(
        Effect.asVoid,
        Effect.withSpan("MailAccounts.recordGrant"),
        Effect.annotateLogs({ accountId })
      ),
  } satisfies Pick<
    MailAccountsShape,
    "requestPermission" | "pendingPermission" | "recordGrant"
  >;
});
