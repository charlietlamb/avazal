import type { Database } from "@avazal/db/client";
import { mailAccount, mailSyncState } from "@avazal/db/schema";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { isInbound } from "./provider-labels";

type Db = typeof Database.Service;

const inboundSince = (since: Date) =>
  sql`m.account_id = ${mailAccount.id}
    AND m.internal_date > ${since}
    AND ${isInbound(sql.raw("m.provider_labels"))}`;

export const inboxMailboxes = (db: Db, organizationId: string, since: Date) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      status: mailAccount.status,
      statusReason: mailAccount.statusReason,
      backfillCompletedAt: mailSyncState.backfillCompletedAt,
      total: sql<number>`(
        SELECT count(*) FROM mail_messages m WHERE ${inboundSince(since)}
      )`.mapWith(Number),
      sorted: sql<number>`(
        SELECT count(*) FROM mail_messages m
        JOIN mail_classifications c ON c.message_id = m.id
        WHERE ${inboundSince(since)}
      )`.mapWith(Number),
    })
    .from(mailAccount)
    .leftJoin(mailSyncState, eq(mailSyncState.accountId, mailAccount.id))
    .where(
      and(
        eq(mailAccount.organizationId, organizationId),
        ne(mailAccount.status, "Disconnected")
      )
    )
    .orderBy(asc(mailAccount.createdAt));
