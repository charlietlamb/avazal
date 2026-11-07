import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailClassification,
  mailMessage,
} from "@avazal/db/schema";
import { SYNCING_STATUSES } from "@avazal/mail/domain/account";
import {
  isInbound,
  outsideSpamAndTrash,
} from "@avazal/mail/repositories/messages/provider-labels";
import { and, desc, eq, gt, inArray, isNull, lt, not } from "drizzle-orm";

type Db = typeof Database.Service;

export interface SweepWindow {
  readonly limit: number;
  readonly since: Date;
  readonly syncedBefore: Date;
}

export const recentInbound = (db: Db, accountId: string, since: Date) =>
  db
    .select({ messageId: mailMessage.id })
    .from(mailMessage)
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        eq(mailMessage.needsBody, false),
        gt(mailMessage.internalDate, since),
        isInbound(mailMessage.providerLabels),
        outsideSpamAndTrash(mailMessage.providerLabels)
      )
    )
    .orderBy(desc(mailMessage.internalDate))
    .then((rows) => rows.map((row) => row.messageId));

export const unclassifiedReady = (db: Db, window: SweepWindow) =>
  db
    .select({ accountId: mailMessage.accountId, messageId: mailMessage.id })
    .from(mailMessage)
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .leftJoin(
      mailClassification,
      eq(mailClassification.messageId, mailMessage.id)
    )
    .where(
      and(
        isNull(mailClassification.messageId),
        not(mailMessage.needsBody),
        inArray(mailAccount.status, [...SYNCING_STATUSES]),
        gt(mailMessage.internalDate, window.since),
        lt(mailMessage.syncedAt, window.syncedBefore),
        isInbound(mailMessage.providerLabels),
        outsideSpamAndTrash(mailMessage.providerLabels)
      )
    )
    .orderBy(desc(mailMessage.internalDate))
    .limit(window.limit);
