import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailMessage,
  mailMessageBody,
  mailThread,
  account as oauthAccount,
} from "@avazal/db/schema";
import { and, asc, eq, gte, lt, notInArray, or, sql } from "drizzle-orm";
import { INACTIVE_STATUSES } from "../../domain/account";
import { notDraft } from "../messages/provider-labels";
import { gmailGrant } from "./gmail-grant";

const SETTLE_MS = 30_000;

export interface PageCursor {
  readonly at: string;
  readonly id: string;
}

export interface ReadyPageRequest {
  readonly accountId: string;
  readonly after: PageCursor | null;
  readonly email: string;
  readonly limit: number;
  readonly now: Date;
  readonly organizationId: string;
  readonly since: Date;
  readonly userId: string;
}

const rootOf = sql<string>`(select r.provider_message_id from mail_messages r
  where r.thread_id = ${mailMessage.threadId} order by r.internal_date, r.id limit 1)`;

const afterCursor = (after: PageCursor | null) =>
  after === null
    ? undefined
    : or(
        sql`${mailMessage.syncedAt} > ${after.at}::timestamptz`,
        and(
          sql`${mailMessage.syncedAt} = ${after.at}::timestamptz`,
          sql`${mailMessage.id} > ${after.id}`
        )
      );

export const pageRows = (
  db: typeof Database.Service,
  {
    accountId,
    after,
    email,
    limit,
    now,
    organizationId,
    since,
    userId,
  }: ReadyPageRequest
) =>
  db
    .select({
      id: mailMessage.id,
      gmailAddedHistoryId: mailMessage.gmailAddedHistoryId,
      gmailAddedGrantGeneration: sql<string | null>`CASE
        WHEN ${mailAccount.status} = 'Live'
          AND ${mailAccount.disconnectStartedAt} IS NULL
          AND ${mailMessage.gmailAddedGrantGeneration} = ${oauthAccount.gmailGrantGeneration}
        THEN ${mailMessage.gmailAddedGrantGeneration} END`,
      accountId: mailMessage.accountId,
      providerMessageId: mailMessage.providerMessageId,
      providerThreadId: mailThread.providerThreadId,
      rootId: rootOf,
      email: mailAccount.email,
      fromAddress: mailMessage.fromAddress,
      toAddress: mailMessage.toAddress,
      ccAddress: mailMessage.ccAddress,
      subject: mailMessage.subject,
      snippet: mailMessage.snippet,
      headers: mailMessage.headers,
      providerLabels: mailMessage.providerLabels,
      internalDate: mailMessage.internalDate,
      syncedAt: mailMessage.syncedAt,
      syncedAtText: sql<string>`${mailMessage.syncedAt}::text`,
      needsBody: mailMessage.needsBody,
      messageId: mailMessageBody.messageId,
      sealedText: mailMessageBody.sealedText,
    })
    .from(mailMessage)
    .innerJoin(mailThread, eq(mailThread.id, mailMessage.threadId))
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .innerJoin(oauthAccount, gmailGrant)
    .leftJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailAccount.id, accountId),
        eq(mailAccount.organizationId, organizationId),
        eq(mailAccount.userId, userId),
        eq(mailAccount.provider, "gmail"),
        sql`lower(${mailAccount.email}) = lower(${email})`,
        notInArray(mailAccount.status, [...INACTIVE_STATUSES]),
        gte(mailMessage.internalDate, since),
        lt(mailMessage.syncedAt, new Date(now.getTime() - SETTLE_MS)),
        notDraft(mailMessage.providerLabels),
        afterCursor(after)
      )
    )
    .orderBy(asc(mailMessage.syncedAt), asc(mailMessage.id))
    .limit(limit);
