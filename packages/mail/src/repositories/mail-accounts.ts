import { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import { Database } from "@avazal/db/client";
import {
  account,
  gmailSyncRow,
  googleSyncState,
  mailAccount,
} from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, asc, desc, eq, gte, isNotNull, ne, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import {
  type AccountSignal,
  type MailAccountId,
  MailAccountStatus,
  toMailAccountId,
} from "../domain/account";
import { applySignalInTx, statusColumns } from "./events";

export interface NewMailbox {
  readonly authAccountId: string | null;
  readonly email: string | null;
  readonly id: MailAccountId;
  readonly now: Date;
  readonly organizationId: string;
  readonly provider: string;
  readonly scope?: string | null;
  readonly userId: string;
}

export interface TokenSubject {
  readonly accountId: MailAccountId;
  readonly providerAccountId: string;
  readonly providerId: string;
  readonly status: MailAccountStatus;
  readonly tokenFailingSince: Date | null;
  readonly tokenFailures: number;
  readonly userId: string;
}

export interface SendingMailbox {
  readonly createdAt: Date;
  readonly email: string;
  readonly id: MailAccountId;
  readonly organizationId: string;
  readonly provider: string;
  readonly scope: string | null;
  readonly userId: string;
}

export interface MailboxScope {
  readonly organizationId: string;
  readonly userId?: string;
}

export interface MailAccountsShape {
  readonly applySignal: (
    accountId: MailAccountId,
    signal: AccountSignal,
    now: Date
  ) => Effect.Effect<MailAccountStatus | undefined>;
  readonly clearTokenFailures: (
    accountId: MailAccountId
  ) => Effect.Effect<void>;
  readonly create: (
    mailbox: NewMailbox
  ) => Effect.Effect<MailAccountId | undefined>;
  readonly findByAuthAccount: (
    authAccountId: string
  ) => Effect.Effect<
    | { readonly id: MailAccountId; readonly status: MailAccountStatus }
    | undefined
  >;
  readonly pendingPermission: (
    userId: string,
    since: Date
  ) => Effect.Effect<MailAccountId | undefined>;
  readonly recordGrant: (
    accountId: MailAccountId,
    scope: string | null
  ) => Effect.Effect<void>;
  readonly recordTokenFailure: (
    accountId: MailAccountId,
    now: Date
  ) => Effect.Effect<{ readonly failures: number; readonly since: Date }>;
  readonly remove: (accountId: MailAccountId, now: Date) => Effect.Effect<void>;
  readonly requestPermission: (
    owner: Session,
    accountId: MailAccountId | undefined,
    now: Date
  ) => Effect.Effect<boolean>;
  readonly sendingMailboxes: (
    scope?: MailboxScope
  ) => Effect.Effect<readonly SendingMailbox[]>;
  readonly status: (
    accountId: MailAccountId
  ) => Effect.Effect<MailAccountStatus | undefined>;
  readonly tokenSubject: (
    accountId: MailAccountId
  ) => Effect.Effect<TokenSubject | undefined>;
}

export class MailAccounts extends Context.Tag("@avazal/mail/MailAccounts")<
  MailAccounts,
  MailAccountsShape
>() {}

const decodeStatus = Schema.decodeUnknownSync(MailAccountStatus);

export const MailAccountsLive = Layer.effect(
  MailAccounts,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* Keyring;

    return MailAccounts.of({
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
                  status: decodeStatus({
                    _tag: row.status,
                    reason: row.statusReason,
                  }),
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
                eq(mailAccount.organizationId, owner.organizationId),
                eq(mailAccount.userId, owner.userId),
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
          Effect.map(([row]) =>
            row
              ? decodeStatus({ _tag: row.status, reason: row.statusReason })
              : undefined
          ),
          Effect.withSpan("MailAccounts.status"),
          Effect.annotateLogs({ accountId })
        ),
      tokenSubject: (accountId) =>
        Effect.promise(() =>
          db
            .select({
              userId: mailAccount.userId,
              providerId: account.providerId,
              providerAccountId: account.accountId,
              status: mailAccount.status,
              statusReason: mailAccount.statusReason,
              tokenFailures: googleSyncState.tokenFailures,
              tokenFailingSince: googleSyncState.tokenFailingSince,
            })
            .from(mailAccount)
            .innerJoin(account, eq(account.id, mailAccount.authAccountId))
            .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
            .where(eq(mailAccount.id, accountId))
        ).pipe(
          Effect.map(([row]) =>
            row
              ? {
                  accountId,
                  userId: row.userId,
                  providerId: row.providerId,
                  providerAccountId: row.providerAccountId,
                  status: decodeStatus({
                    _tag: row.status,
                    reason: row.statusReason,
                  }),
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
            .update(googleSyncState)
            .set({
              tokenFailures: sql`${googleSyncState.tokenFailures} + 1`,
              tokenFailingSince: sql`COALESCE(${googleSyncState.tokenFailingSince}, ${now})`,
              updatedAt: now,
            })
            .where(gmailSyncRow(accountId))
            .returning({
              failures: googleSyncState.tokenFailures,
              since: googleSyncState.tokenFailingSince,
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
            .update(googleSyncState)
            .set({ tokenFailures: 0, tokenFailingSince: null })
            .where(gmailSyncRow(accountId))
        ).pipe(
          Effect.asVoid,
          Effect.withSpan("MailAccounts.clearTokenFailures"),
          Effect.annotateLogs({ accountId })
        ),
      applySignal: (accountId, signal, now) =>
        Effect.promise(() =>
          db.transaction((tx) => applySignalInTx(tx, accountId, signal, now))
        ).pipe(
          Effect.withSpan("MailAccounts.applySignal"),
          Effect.annotateLogs({ accountId, signal: signal._tag })
        ),
    });
  })
);
