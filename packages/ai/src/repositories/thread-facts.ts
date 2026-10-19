import type { Database } from "@avazal/db/client";
import { type SQL, sql } from "drizzle-orm";

type Db = typeof Database.Service;

export interface ThreadFactsRow {
  readonly account_id: string;
  readonly classified_tab: string | null;
  readonly counterpart_from: string;
  readonly draft_edited_body: string | null;
  readonly draft_id: string | null;
  readonly draft_status: unknown;
  readonly id: string;
  readonly label_ids: readonly string[];
  readonly last_message_at: Date;
  readonly message_count: number;
  readonly override_action: unknown;
  readonly owner_sent_last_at: Date | null;
  readonly snippet: string;
  readonly sorting: boolean;
  readonly subject: string;
  readonly unread: boolean;
}

export const senderEmailSql = (fromAddress: SQL) =>
  sql`lower(trim(coalesce(substring(${fromAddress} from '<([^>]+)>'), ${fromAddress})))`;

const isSent = (alias: string) =>
  sql.raw(`'SENT' = ANY(${alias}.provider_labels)`);

const threadFacts = (db: Db, scope: SQL, sortSince: Date) =>
  db
    .execute<ThreadFactsRow & Record<string, unknown>>(
      sql`
      SELECT t.id, t.account_id, t.subject, t.snippet, t.last_message_at,
        CASE WHEN ${isSent("latest")} THEN latest.internal_date END AS owner_sent_last_at,
        COALESCE(inbound.from_address, split_part(latest.to_address, ',', 1), '') AS counterpart_from,
        classified.tab AS classified_tab,
        so.action AS override_action,
        d.id AS draft_id, d.status AS draft_status, d.edited_body AS draft_edited_body,
        ARRAY(
          SELECT DISTINCT a.label_id FROM smart_label_assignments a
          JOIN mail_messages lm ON lm.id = a.message_id
          WHERE lm.thread_id = t.id ORDER BY a.label_id
        ) AS label_ids,
        (SELECT count(*)::int FROM mail_messages c WHERE c.thread_id = t.id) AS message_count,
        EXISTS (
          SELECT 1 FROM mail_messages u
          WHERE u.thread_id = t.id AND 'UNREAD' = ANY(u.provider_labels)
        ) AS unread,
        COALESCE(inbound.internal_date > ${sortSince} AND NOT EXISTS (
          SELECT 1 FROM mail_classifications sc WHERE sc.message_id = inbound.id
        ), false) AS sorting
      FROM mail_threads t
      JOIN mail_accounts a ON a.id = t.account_id AND a.status <> 'Disconnected'
      LEFT JOIN LATERAL (
        SELECT m.from_address, m.to_address, m.provider_labels, m.internal_date FROM mail_messages m
        WHERE m.thread_id = t.id
        ORDER BY m.delivery_report, m.internal_date DESC LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT m.id, m.from_address, m.internal_date FROM mail_messages m
        WHERE m.thread_id = t.id AND NOT ${isSent("m")} AND NOT m.delivery_report
        ORDER BY m.internal_date DESC LIMIT 1
      ) inbound ON true
      LEFT JOIN LATERAL (
        SELECT c.tab FROM mail_messages m
        JOIN mail_classifications c ON c.message_id = m.id
        WHERE m.thread_id = t.id AND NOT ${isSent("m")} AND NOT m.delivery_report
        ORDER BY m.internal_date DESC LIMIT 1
      ) classified ON true
      LEFT JOIN mail_drafts d ON d.thread_id = t.id
      LEFT JOIN sender_overrides so
        ON so.account_id = t.account_id
        AND so.sender_email = ${senderEmailSql(sql`inbound.from_address`)}
      WHERE ${scope}
      ORDER BY t.last_message_at DESC, t.id`
    )
    .then((result) => result.rows);

export interface ThreadWindows {
  readonly sentSince: Date;
  readonly sortSince: Date;
}

export const inboxThreadFacts = (
  db: Db,
  organizationId: string,
  { sentSince, sortSince }: ThreadWindows
) =>
  threadFacts(
    db,
    sql`t.organization_id = ${organizationId} AND (EXISTS (
      SELECT 1 FROM mail_messages i
      WHERE i.thread_id = t.id AND 'INBOX' = ANY(i.provider_labels)
    ) OR (${isSent("latest")} AND latest.internal_date > ${sentSince}
      AND (t.archived_at IS NULL OR latest.internal_date > t.archived_at)))`,
    sortSince
  );

export const oneThreadFacts = (
  db: Db,
  organizationId: string,
  threadId: string,
  sortSince: Date
) =>
  threadFacts(
    db,
    sql`t.organization_id = ${organizationId} AND t.id = ${threadId}`,
    sortSince
  ).then((rows) => rows[0]);
