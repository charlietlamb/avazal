import type { Database } from "@avazal/db/client";
import type { Session } from "@avazal/schema/mail";
import { type SQL, sql } from "drizzle-orm";
import { isInbound, isSent, notDraft } from "./provider-labels";

const viewerThreads = (viewer: Session) =>
  sql`t.organization_id = ${viewer.organizationId} AND a.user_id = ${viewer.userId}`;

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
  readonly typical_reply_hours: number | null;
  readonly unread: boolean;
}

export const senderEmailSql = (fromAddress: SQL) =>
  sql`lower(trim(coalesce(substring(${fromAddress} from '<([^>]+)>'), ${fromAddress})))`;

const labelsOf = (alias: string) => sql.raw(`${alias}.provider_labels`);

const isAutoReply = (alias: string) =>
  sql.raw(
    `coalesce(nullif(lower(trim(${alias}.headers->>'auto-submitted')), ''), 'no') <> 'no'`
  );

const addressesSomeoneElse = (alias: string) =>
  sql`EXISTS (
    SELECT 1 FROM regexp_split_to_table(${sql.raw(`${alias}.to_address || ',' || ${alias}.cc_address`)}, ',') AS part
    WHERE trim(part) <> ''
      AND ${senderEmailSql(sql`part`)} IS DISTINCT FROM lower(a.email)
  )`;

const threadFacts = (db: Db, scope: SQL, sortSince: Date) =>
  db
    .execute<ThreadFactsRow & Record<string, unknown>>(
      sql`
      SELECT t.id, t.account_id, t.subject, t.snippet, t.last_message_at,
        CASE WHEN ${isSent(labelsOf("latest"))} AND latest.to_someone_else
          THEN latest.internal_date END AS owner_sent_last_at,
        COALESCE(inbound.from_address, split_part(latest.to_address, ',', 1), '') AS counterpart_from,
        classified.tab AS classified_tab,
        waited.typical_reply_hours,
        so.action AS override_action,
        d.id AS draft_id, d.status AS draft_status, d.edited_body AS draft_edited_body,
        ARRAY(
          SELECT DISTINCT a.label_id FROM smart_label_assignments a
          JOIN mail_messages lm ON lm.id = a.message_id
          WHERE lm.thread_id = t.id ORDER BY a.label_id
        ) AS label_ids,
        (
          SELECT count(*)::int FROM mail_messages c
          WHERE c.thread_id = t.id AND ${notDraft(labelsOf("c"))}
        ) AS message_count,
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
        SELECT m.from_address, m.to_address, m.provider_labels, m.internal_date,
          ${addressesSomeoneElse("m")} AS to_someone_else
        FROM mail_messages m
        WHERE m.thread_id = t.id AND ${notDraft(labelsOf("m"))}
        ORDER BY m.delivery_report, ${isAutoReply("m")}, m.internal_date DESC LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT m.id, m.from_address, m.internal_date FROM mail_messages m
        WHERE m.thread_id = t.id AND ${isInbound(labelsOf("m"))} AND NOT m.delivery_report
        ORDER BY m.internal_date DESC LIMIT 1
      ) inbound ON true
      LEFT JOIN LATERAL (
        SELECT c.tab FROM mail_messages m
        JOIN mail_classifications c ON c.message_id = m.id
        WHERE m.thread_id = t.id AND ${isInbound(labelsOf("m"))} AND NOT m.delivery_report
        ORDER BY m.internal_date DESC LIMIT 1
      ) classified ON true
      LEFT JOIN LATERAL (
        SELECT ct.typical_reply_hours FROM contact_emails ce
        JOIN contacts ct ON ct.id = ce.contact_id
        WHERE ce.organization_id = t.organization_id AND ce.user_id = a.user_id
          AND ce.address = ${senderEmailSql(sql`split_part(latest.to_address, ',', 1)`)}
      ) waited ON ${isSent(labelsOf("latest"))}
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
  viewer: Session,
  { sentSince, sortSince }: ThreadWindows
) =>
  threadFacts(
    db,
    sql`${viewerThreads(viewer)} AND (EXISTS (
      SELECT 1 FROM mail_messages i
      WHERE i.thread_id = t.id AND 'INBOX' = ANY(i.provider_labels)
    ) OR (${isSent(labelsOf("latest"))} AND latest.internal_date > ${sentSince}
      AND (t.archived_at IS NULL OR latest.internal_date > t.archived_at)))`,
    sortSince
  );

export const oneThreadFacts = (
  db: Db,
  viewer: Session,
  threadId: string,
  sortSince: Date
) =>
  threadFacts(
    db,
    sql`${viewerThreads(viewer)} AND t.id = ${threadId}`,
    sortSince
  ).then((rows) => rows[0]);

export interface SpamCandidateRow {
  readonly known: boolean;
  readonly labels: readonly string[];
  readonly received_at: Date;
  readonly sender: string;
  readonly thread_id: string;
}

export const spamCandidates = (db: Db, viewer: Session, since: Date) =>
  db
    .execute<SpamCandidateRow & Record<string, unknown>>(
      sql`
      SELECT DISTINCT ON (s.thread_id) s.thread_id, s.provider_labels AS labels,
        s.internal_date AS received_at,
        ${senderEmailSql(sql`s.from_address`)} AS sender,
        EXISTS (
          SELECT 1 FROM mail_messages o
          WHERE o.account_id = s.account_id AND o.thread_id <> s.thread_id
            AND NOT 'SPAM' = ANY(o.provider_labels)
            AND (
              ${senderEmailSql(sql`o.from_address`)} = ${senderEmailSql(sql`s.from_address`)}
              OR ('SENT' = ANY(o.provider_labels) AND position(
                ${senderEmailSql(sql`s.from_address`)} IN lower(o.to_address || ' ' || o.cc_address)
              ) > 0)
            )
        ) AS known
      FROM mail_messages s
      JOIN mail_accounts a ON a.id = s.account_id AND a.status <> 'Disconnected'
      WHERE s.organization_id = ${viewer.organizationId}
        AND a.user_id = ${viewer.userId}
        AND 'SPAM' = ANY(s.provider_labels)
        AND s.internal_date > ${since}
      ORDER BY s.thread_id, s.internal_date DESC`
    )
    .then((result) => result.rows);

export const threadFactsIn = (
  db: Db,
  viewer: Session,
  threadIds: readonly string[],
  sortSince: Date
) =>
  threadIds.length === 0
    ? Promise.resolve([])
    : threadFacts(
        db,
        sql`${viewerThreads(viewer)} AND t.id IN (${sql.join(
          threadIds.map((id) => sql`${id}`),
          sql`, `
        )})`,
        sortSince
      );
