import type { Database } from "@avazal/db/client";
import { gmailSyncRow, googleSyncState, mailAccount } from "@avazal/db/schema";
import { isInbound } from "@avazal/mail/repositories/messages/provider-labels";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, ne, sql } from "drizzle-orm";

type Db = typeof Database.Service;

const inboundSince = (since: Date) =>
  sql`m.account_id = ${mailAccount.id}
    AND m.internal_date > ${since}
    AND ${isInbound(sql.raw("m.provider_labels"))}`;

export const inboxMailboxes = (db: Db, viewer: Session, since: Date) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      status: mailAccount.status,
      statusReason: mailAccount.statusReason,
      backfillCompletedAt: googleSyncState.backfillCompletedAt,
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
    .leftJoin(googleSyncState, gmailSyncRow(mailAccount.id))
    .where(
      and(
        eq(mailAccount.organizationId, viewer.organizationId),
        eq(mailAccount.userId, viewer.userId),
        ne(mailAccount.status, "Disconnected")
      )
    )
    .orderBy(asc(mailAccount.createdAt));
