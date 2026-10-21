import type { Database } from "@avazal/db/client";
import { account, mailAccount, senderOverride } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import { and, asc, desc, eq, ne } from "drizzle-orm";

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

export const ownedSenderOverrides = (db: Db, owner: Session) =>
  db
    .select({
      accountId: senderOverride.accountId,
      mailboxEmail: mailAccount.email,
      senderEmail: senderOverride.senderEmail,
      action: senderOverride.action,
      updatedAt: senderOverride.updatedAt,
    })
    .from(senderOverride)
    .innerJoin(mailAccount, eq(mailAccount.id, senderOverride.accountId))
    .where(ownedBy(owner))
    .orderBy(desc(senderOverride.updatedAt), asc(senderOverride.senderEmail));
