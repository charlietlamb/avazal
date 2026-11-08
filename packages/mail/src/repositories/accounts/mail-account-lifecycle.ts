import { Keyring } from "@avazal/crypto/keys/keyring";
import { mailScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import { googleSyncState, mailAccount } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { and, asc, eq, isNotNull, ne } from "drizzle-orm";
import { Effect } from "effect";
import { applySignalInTx, statusColumns, statusOf } from "../sync/events";
import type { MailAccountsShape } from "./mail-accounts";

export const makeMailAccountLifecycle = Effect.gen(function* () {
  const db = yield* Database;
  const keyring = yield* Keyring;
  return {
    create: (mailbox) =>
      Effect.promise(() =>
        db.transaction(async (tx) => {
          const [inserted] = await tx
            .insert(mailAccount)
            .values({
              id: mailbox.id,
              organizationId: mailbox.organizationId,
              userId: mailbox.userId,
              authAccountId: mailbox.authAccountId,
              provider: mailbox.provider,
              email: mailbox.email,
              scope: mailbox.scope ?? null,
              ...statusColumns({ _tag: "Connecting" }),
              createdAt: mailbox.now,
              updatedAt: mailbox.now,
            })
            .onConflictDoNothing()
            .returning({ id: mailAccount.id });
          if (!inserted) {
            return;
          }
          await tx.insert(googleSyncState).values({
            accountId: mailbox.id,
            organizationId: mailbox.organizationId,
            updatedAt: mailbox.now,
          });
          return mailbox.id;
        })
      ).pipe(
        Effect.withSpan("MailAccounts.create"),
        Effect.annotateLogs({
          accountId: mailbox.id,
          authAccountId: mailbox.authAccountId,
        })
      ),
    findByAuthAccount: (authAccountId) =>
      Effect.promise(() =>
        db
          .select({
            id: mailAccount.id,
            status: mailAccount.status,
            statusReason: mailAccount.statusReason,
          })
          .from(mailAccount)
          .where(eq(mailAccount.authAccountId, authAccountId))
      ).pipe(
        Effect.map(([row]) =>
          row
            ? {
                id: toMailAccountId(row.id),
                status: statusOf(row),
              }
            : undefined
        ),
        Effect.withSpan("MailAccounts.findByAuthAccount"),
        Effect.annotateLogs({ authAccountId })
      ),
    remove: (accountId, now) =>
      Effect.promise(() =>
        db
          .update(mailAccount)
          .set({ authAccountId: null, updatedAt: now })
          .where(eq(mailAccount.id, accountId))
      ).pipe(
        Effect.zipRight(keyring.destroy(mailScope(accountId))),
        Effect.asVoid,
        Effect.withSpan("MailAccounts.remove"),
        Effect.annotateLogs({ accountId })
      ),
    status: (accountId) =>
      Effect.promise(() =>
        db
          .select({
            status: mailAccount.status,
            statusReason: mailAccount.statusReason,
          })
          .from(mailAccount)
          .where(eq(mailAccount.id, accountId))
      ).pipe(
        Effect.map(([row]) => (row ? statusOf(row) : undefined)),
        Effect.withSpan("MailAccounts.status"),
        Effect.annotateLogs({ accountId })
      ),
    applySignal: (accountId, signal, now) =>
      Effect.promise(() =>
        db.transaction((tx) => applySignalInTx(tx, accountId, signal, now))
      ).pipe(
        Effect.withSpan("MailAccounts.applySignal"),
        Effect.annotateLogs({ accountId, signal: signal._tag })
      ),
    sendingMailboxes: (scope) =>
      Effect.promise(() =>
        db
          .select({
            id: mailAccount.id,
            organizationId: mailAccount.organizationId,
            userId: mailAccount.userId,
            email: mailAccount.email,
            provider: mailAccount.provider,
            scope: mailAccount.scope,
            createdAt: mailAccount.createdAt,
          })
          .from(mailAccount)
          .where(
            and(
              isNotNull(mailAccount.email),
              ne(mailAccount.status, "Disconnected"),
              scope
                ? eq(mailAccount.organizationId, scope.organizationId)
                : undefined,
              scope?.userId === undefined
                ? undefined
                : eq(mailAccount.userId, scope.userId)
            )
          )
          .orderBy(asc(mailAccount.createdAt), asc(mailAccount.id))
      ).pipe(
        Effect.map((rows) =>
          rows.flatMap((row) =>
            row.email
              ? [{ ...row, id: toMailAccountId(row.id), email: row.email }]
              : []
          )
        ),
        Effect.withSpan("MailAccounts.sendingMailboxes")
      ),
  } satisfies Pick<
    MailAccountsShape,
    | "create"
    | "findByAuthAccount"
    | "remove"
    | "status"
    | "applySignal"
    | "sendingMailboxes"
  >;
});
