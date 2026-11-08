import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { account, mailAccount, senderOverride } from "@avazal/db/schema";
import { SenderOverride } from "@avazal/schema/mail/ai";
import { grantsOf } from "@avazal/schema/mail/sending/deliverability";
import type {
  ConnectedMailbox,
  SenderRule,
} from "@avazal/schema/mail/settings";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, ne } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { SenderOverrides } from "../sealing/sealed-tables";

type Db = typeof Database.Service;

const ownedBy = (owner: Session) =>
  and(
    eq(mailAccount.organizationId, owner.organizationId),
    eq(mailAccount.userId, owner.userId)
  );

const storedMailboxes = (db: Db, owner: Session) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      provider: mailAccount.provider,
      status: mailAccount.status,
      statusReason: mailAccount.statusReason,
      scope: mailAccount.scope,
      providerId: account.providerId,
      providerAccountId: account.accountId,
    })
    .from(mailAccount)
    .leftJoin(account, eq(account.id, mailAccount.authAccountId))
    .where(and(ownedBy(owner), ne(mailAccount.status, "Disconnected")))
    .orderBy(asc(mailAccount.createdAt));

const storedSenderOverrides = (db: Db, owner: Session) =>
  db
    .select({
      accountId: senderOverride.accountId,
      mailboxEmail: mailAccount.email,
      senderEmail: senderOverride.senderEmail,
      senderLookup: senderOverride.senderLookup,
      action: senderOverride.action,
      updatedAt: senderOverride.updatedAt,
    })
    .from(senderOverride)
    .innerJoin(mailAccount, eq(mailAccount.id, senderOverride.accountId))
    .where(ownedBy(owner));

const decodeOverride = Schema.decodeUnknownSync(SenderOverride);

export const ownedMailboxes = Effect.gen(function* () {
  const db = yield* Database;
  return (owner: Session): Effect.Effect<readonly ConnectedMailbox[]> =>
    Effect.promise(() => storedMailboxes(db, owner)).pipe(
      Effect.map((rows) =>
        rows.map(({ providerId, providerAccountId, scope, ...mailbox }) => ({
          ...mailbox,
          connection:
            providerId && providerAccountId
              ? { providerId, accountId: providerAccountId }
              : null,
          grants: grantsOf(scope),
        }))
      )
    );
});

export const ownedSenderOverrides = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session): Effect.Effect<readonly SenderRule[]> =>
    Effect.promise(() => storedSenderOverrides(db, owner)).pipe(
      Effect.flatMap((rows) => sealed.open(SenderOverrides, rows)),
      Effect.map((rows) =>
        rows
          .toSorted(
            (a, b) =>
              b.updatedAt.getTime() - a.updatedAt.getTime() ||
              a.senderEmail.localeCompare(b.senderEmail)
          )
          .map(({ senderLookup, action, ...rule }) => ({
            ...rule,
            override: decodeOverride(action),
          }))
      )
    );
});
