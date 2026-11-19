import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  hasLabel,
  isInbound,
  isPrimary,
  isSent,
} from "@avazal/mail/repositories/messages/provider-labels";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import {
  MailMessages,
  MailThreads,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import type { DraftStatus } from "@avazal/schema/mail/ai";
import {
  formatAddress,
  parseAddressList,
} from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";

const viewerThreads = (viewer: Session) =>
  sql`t.organization_id = ${viewer.organizationId} AND a.user_id = ${viewer.userId}`;

type Db = typeof Database.Service;

export interface ThreadFactsRow {
  readonly account_id: string;
  readonly classified_tab: string | null;
  readonly counterpart_from: string;
  readonly draft_edited_body: string | null;
  readonly draft_id: string | null;
  readonly draft_status: DraftStatus | null;
  readonly id: string;
  readonly in_primary: boolean;
  readonly last_message_at: Date;
  readonly message_count: number;
  readonly owner_sent_last: boolean;
  readonly snippet: string;
  readonly sorting: boolean;
  readonly subject: string;
  readonly unread: boolean;
}

interface StoredThreadRow {
  readonly account_email: string | null;
  readonly accountId: string;
  readonly classified_tab: string | null;
  readonly draft_edited_body: Uint8Array | null;
  readonly draft_id: string | null;
  readonly draft_status: Uint8Array | null;
  readonly id: string;
  readonly in_primary: boolean;
  readonly inbound_from: Uint8Array | null;
  readonly inbound_provider_message_id: string | null;
  readonly last_message_at: Date;
  readonly latest_cc: Uint8Array | null;
  readonly latest_provider_message_id: string | null;
  readonly latest_sent: boolean;
  readonly latest_to: Uint8Array | null;
  readonly message_count: number;
  readonly providerThreadId: string;
  readonly snippet: Uint8Array;
  readonly sorting: boolean;
  readonly subject: Uint8Array;
  readonly unread: boolean;
}

const labelsOf = (alias: string) => sql.raw(`${alias}.provider_labels`);

const storedThreads = (db: Db, scope: SQL, sortSince: Date) =>
  db.execute<StoredThreadRow & Record<string, unknown>>(
    sql`
      SELECT t.id, t.account_id AS "accountId",
        t.provider_thread_id AS "providerThreadId", t.subject, t.snippet,
        t.last_message_at, t.message_count, t.has_unread AS unread,
        a.email AS account_email,
        latest.provider_message_id AS latest_provider_message_id,
        latest.to_address AS latest_to, latest.cc_address AS latest_cc,
        COALESCE(${isSent(labelsOf("latest"))}, false) AS latest_sent,
        inbound.provider_message_id AS inbound_provider_message_id,
        inbound.from_address AS inbound_from,
        classified.tab AS classified_tab,
        EXISTS (
          SELECT 1 FROM mail_messages pm WHERE pm.thread_id = t.id
            AND ${hasLabel(labelsOf("pm"), "INBOX")} AND ${isPrimary(labelsOf("pm"))}
        ) AS in_primary,
        d.id AS draft_id, d.status AS draft_status, d.edited_body AS draft_edited_body,
        COALESCE(inbound.internal_date > ${sortSince} AND NOT EXISTS (
          SELECT 1 FROM mail_classifications sc WHERE sc.message_id = inbound.id
        ), false) AS sorting
      FROM mail_threads t
      JOIN mail_accounts a ON a.id = t.account_id AND a.status <> 'Disconnected'
      LEFT JOIN mail_messages latest ON latest.id = t.latest_message_id
      LEFT JOIN mail_messages inbound ON inbound.id = t.latest_inbound_message_id
      LEFT JOIN LATERAL (
        SELECT c.tab FROM mail_messages m
        JOIN mail_classifications c ON c.message_id = m.id
        WHERE m.thread_id = t.id AND ${isInbound(labelsOf("m"))}
        ORDER BY m.internal_date DESC LIMIT 1
      ) classified ON true
      LEFT JOIN mail_drafts d ON d.thread_id = t.id
      WHERE ${scope}
      ORDER BY t.last_message_at DESC, t.id`
  );

const addressesSomeoneElse = (
  latest: { readonly ccAddress: string; readonly toAddress: string },
  accountEmail: string | null
) => {
  const own = accountEmail?.toLowerCase();
  return [latest.toAddress, latest.ccAddress]
    .flatMap((list) => parseAddressList(list))
    .some((address) => address.email !== own);
};

const messageOf = <C>(
  row: StoredThreadRow,
  providerMessageId: string | null,
  cells: C | undefined
) =>
  providerMessageId === null || cells === undefined
    ? []
    : [
        {
          threadId: row.id,
          accountId: row.accountId,
          providerMessageId,
          ...cells,
        },
      ];

const draftFacts = (
  draftId: string | null,
  opened: ReadonlyMap<
    string,
    {
      readonly editedBody: string | null;
      readonly id: string;
      readonly status: DraftStatus;
    }
  >
) => {
  const draft = draftId === null ? undefined : opened.get(draftId);
  return draft === undefined
    ? { draft_id: null, draft_status: null, draft_edited_body: null }
    : {
        draft_id: draft.id,
        draft_status: draft.status,
        draft_edited_body: draft.editedBody,
      };
};

const byThread = <R extends { readonly threadId: string }>(rows: R[]) =>
  new Map(rows.map((row) => [row.threadId, row]));

type StoredThreadRows = Awaited<ReturnType<typeof storedThreads>>["rows"];

const openThreads = (
  sealed: SealedTablesShape,
  rows: readonly StoredThreadRows[number][]
) =>
  Effect.gen(function* () {
    const threads = yield* sealed.open(MailThreads, rows);
    const draftOf = new Map(
      (yield* sealed.open(
        MailDrafts,
        rows.flatMap((row) =>
          row.draft_id === null || row.draft_status === null
            ? []
            : [
                {
                  id: row.draft_id,
                  accountId: row.accountId,
                  status: row.draft_status,
                  editedBody: row.draft_edited_body,
                },
              ]
        )
      )).map((draft) => [draft.id, draft])
    );
    const latestOf = byThread(
      yield* sealed.open(
        MailMessages,
        rows.flatMap((row) =>
          messageOf(
            row,
            row.latest_provider_message_id,
            row.latest_to === null || row.latest_cc === null
              ? undefined
              : { toAddress: row.latest_to, ccAddress: row.latest_cc }
          )
        )
      )
    );
    const inboundOf = byThread(
      yield* sealed.open(
        MailMessages,
        rows.flatMap((row) =>
          messageOf(
            row,
            row.inbound_provider_message_id,
            row.inbound_from === null
              ? undefined
              : { fromAddress: row.inbound_from }
          )
        )
      )
    );
    return threads.map((row): ThreadFactsRow => {
      const latest = latestOf.get(row.id);
      const firstTo =
        latest === undefined
          ? undefined
          : parseAddressList(latest.toAddress)[0];
      return {
        id: row.id,
        account_id: row.accountId,
        subject: row.subject,
        snippet: row.snippet,
        last_message_at: row.last_message_at,
        owner_sent_last:
          row.latest_sent &&
          latest !== undefined &&
          addressesSomeoneElse(latest, row.account_email),
        counterpart_from:
          inboundOf.get(row.id)?.fromAddress ??
          (firstTo === undefined ? "" : formatAddress(firstTo)),
        classified_tab: row.classified_tab,
        ...draftFacts(row.draft_id, draftOf),
        message_count: row.message_count,
        unread: row.unread,
        in_primary: row.in_primary,
        sorting: row.sorting,
      };
    });
  });

const threadFacts = (
  db: Db,
  sealed: SealedTablesShape,
  scope: SQL,
  sortSince: Date
): Effect.Effect<readonly ThreadFactsRow[]> =>
  Effect.promise(() => storedThreads(db, scope, sortSince)).pipe(
    Effect.flatMap(({ rows }) => openThreads(sealed, rows))
  );

export const inboxThreadFacts = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  sortSince: Date
) =>
  threadFacts(
    db,
    sealed,
    sql`${viewerThreads(viewer)} AND t.in_inbox`,
    sortSince
  );

export const oneThreadFacts = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  threadId: string,
  sortSince: Date
) =>
  threadFacts(
    db,
    sealed,
    sql`${viewerThreads(viewer)} AND t.id = ${threadId}`,
    sortSince
  ).pipe(Effect.map((rows) => rows[0]));
