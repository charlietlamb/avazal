import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailClassification,
  mailMessage,
  mailMessageBody,
} from "@avazal/db/schema";
import { and, asc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";

type Db = typeof Database.Service;

const ACTIVE_STATUSES = ["Backfilling", "Live", "Degraded"] as const;

export interface SweepWindow {
  readonly limit: number;
  readonly since: Date;
  readonly syncedBefore: Date;
}

export const unclassifiedReady = (db: Db, window: SweepWindow) =>
  db
    .select({ accountId: mailMessage.accountId, messageId: mailMessage.id })
    .from(mailMessage)
    .innerJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .leftJoin(
      mailClassification,
      eq(mailClassification.messageId, mailMessage.id)
    )
    .where(
      and(
        isNull(mailClassification.messageId),
        inArray(mailAccount.status, [...ACTIVE_STATUSES]),
        gt(mailMessage.internalDate, window.since),
        lt(mailMessage.syncedAt, window.syncedBefore),
        sql`NOT ('SENT' = ANY(${mailMessage.providerLabels}))`
      )
    )
    .orderBy(asc(mailMessage.internalDate))
    .limit(window.limit);
