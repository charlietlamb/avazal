import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { account, mailAccount, senderOverride } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, ne } from "drizzle-orm";
import { Effect } from "effect";
import { SenderOverrides } from "./sealed-tables";

type Db = typeof Database.Service;

const ownedBy = (owner: Session) =>
  and(
    eq(mailAccount.organizationId, owner.organizationId),
    eq(mailAccount.userId, owner.userId)
  );

export const ownedMailboxes = (db: Db, owner: Session) =>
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

export const ownedSenderOverrides = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session) =>
    Effect.promise(() => storedSenderOverrides(db, owner)).pipe(
      Effect.flatMap((rows) => sealed.open(SenderOverrides, rows)),
      Effect.map((rows) =>
        rows
          .toSorted(
            (a, b) =>
              b.updatedAt.getTime() - a.updatedAt.getTime() ||
              a.senderEmail.localeCompare(b.senderEmail)
          )
          .map(({ senderLookup, ...rule }) => rule)
      )
    );
});
