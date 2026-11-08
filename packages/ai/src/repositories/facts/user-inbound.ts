import type { Database } from "@avazal/db/client";
import { mailAccount, mailMessage } from "@avazal/db/schema";
import { isInbound } from "@avazal/mail/repositories/messages/provider-labels";
import { and, desc, eq, gt, ne } from "drizzle-orm";

type Db = typeof Database.Service;

export interface InboundWindow {
  readonly limit: number;
  readonly since: Date | null;
}

export const userInbound = (db: Db, userId: string, window: InboundWindow) =>
  db
    .select({ accountId: mailMessage.accountId, messageId: mailMessage.id })
    .from(mailMessage)
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .where(
      and(
        eq(mailAccount.userId, userId),
        ne(mailAccount.status, "Disconnected"),
        isInbound(mailMessage.providerLabels),
        window.since === null
          ? undefined
          : gt(mailMessage.internalDate, window.since)
      )
    )
    .orderBy(desc(mailMessage.internalDate), desc(mailMessage.id))
    .limit(window.limit);

export const accountOwner = (db: Db, accountId: string) =>
  db
    .select({
      organizationId: mailAccount.organizationId,
      userId: mailAccount.userId,
    })
    .from(mailAccount)
    .where(eq(mailAccount.id, accountId))
    .then(([row]) => row);
