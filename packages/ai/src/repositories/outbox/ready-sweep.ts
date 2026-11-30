import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailClassification,
  mailClassifySweep,
  mailMessage,
} from "@avazal/db/schema";
import { SYNCING_STATUSES } from "@avazal/mail/domain/account";
import {
  isInbound,
  outsideSpamAndTrash,
} from "@avazal/mail/repositories/messages/provider-labels";
import { and, desc, eq, gt, inArray, isNull, lt, not, or } from "drizzle-orm";

type Db = typeof Database.Service;

export interface SweepWindow {
  readonly limit: number;
  readonly since: Date;
  readonly sweptBefore: Date;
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
    .orderBy(desc(mailMessage.internalDate));

export const unclassifiedReady = (db: Db, window: SweepWindow) =>
  db
    .select({
      accountId: mailMessage.accountId,
      messageId: mailMessage.id,
      organizationId: mailMessage.organizationId,
    })
    .from(mailMessage)
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .leftJoin(
      mailClassification,
      eq(mailClassification.messageId, mailMessage.id)
    )
    .leftJoin(
      mailClassifySweep,
      eq(mailClassifySweep.messageId, mailMessage.id)
    )
    .where(
      and(
        isNull(mailClassification.messageId),
        or(
          isNull(mailClassifySweep.sweptAt),
          lt(mailClassifySweep.sweptAt, window.sweptBefore)
        ),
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

export interface SweptMessage {
  readonly messageId: string;
  readonly organizationId: string;
}

export const markSwept = (
  db: Db,
  swept: readonly SweptMessage[],
  at: Date,
  expiredBefore: Date
) =>
  db.transaction(async (tx) => {
    await tx
      .delete(mailClassifySweep)
      .where(lt(mailClassifySweep.sweptAt, expiredBefore));
    if (swept.length > 0) {
      await tx
        .insert(mailClassifySweep)
        .values(swept.map((message) => ({ ...message, sweptAt: at })))
        .onConflictDoUpdate({
          target: mailClassifySweep.messageId,
          set: { sweptAt: at },
        });
    }
  });
