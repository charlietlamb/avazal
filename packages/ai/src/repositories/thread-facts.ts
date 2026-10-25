import { ContactEmails } from "@avazal/contacts/sealed-tables";
import type { SealedTablesShape } from "@avazal/crypto/sealed-tables";
import type { Database } from "@avazal/db/client";
import { contact, contactEmail, senderOverride } from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/sealed-drafts";
import {
  MailMessages,
  MailThreads,
  senderEmail,
} from "@avazal/mail/sealed-tables";
import type { DraftStatus } from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { formatAddress, parseAddressList } from "@avazal/schema/recipient";
import { and, eq, or, type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { isInbound, isSent, notDraft } from "./provider-labels";
import { SenderOverrides } from "./sealed-tables";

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

interface StoredThreadRow {
  readonly account_email: string | null;
  readonly accountId: string;
  readonly classified_tab: string | null;
  readonly draft_edited_body: Uint8Array | null;
  readonly draft_id: string | null;
  readonly draft_status: Uint8Array | null;
  readonly id: string;
  readonly inbound_from: Uint8Array | null;
  readonly inbound_provider_message_id: string | null;
  readonly label_ids: readonly string[];
  readonly last_message_at: Date;
  readonly latest_cc: Uint8Array | null;
  readonly latest_internal_date: Date | null;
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

interface OpenedThread {
  readonly facts: Omit<
    ThreadFactsRow,
    "override_action" | "typical_reply_hours"
  >;
  readonly inboundSender: string | null;
  readonly waitedAddress: string | null;
}

const labelsOf = (alias: string) => sql.raw(`${alias}.provider_labels`);

const storedThreads = (db: Db, scope: SQL, sortSince: Date) =>
  db
    .execute<StoredThreadRow & Record<string, unknown>>(
      sql`
      SELECT t.id, t.account_id AS "accountId",
        t.provider_thread_id AS "providerThreadId", t.subject, t.snippet,
        t.last_message_at, a.email AS account_email,
        latest.provider_message_id AS latest_provider_message_id,
        latest.to_address AS latest_to, latest.cc_address AS latest_cc,
        latest.internal_date AS latest_internal_date,
        COALESCE(${isSent(labelsOf("latest"))}, false) AS latest_sent,
        inbound.provider_message_id AS inbound_provider_message_id,
        inbound.from_address AS inbound_from,
        classified.tab AS classified_tab,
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
        SELECT m.provider_message_id, m.to_address, m.cc_address,
          m.provider_labels, m.internal_date
        FROM mail_messages m
        WHERE m.thread_id = t.id AND ${notDraft(labelsOf("m"))}
        ORDER BY m.delivery_report, m.auto_submitted, m.internal_date DESC LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT m.id, m.provider_message_id, m.from_address, m.internal_date
        FROM mail_messages m
        WHERE m.thread_id = t.id AND ${isInbound(labelsOf("m"))} AND NOT m.delivery_report
        ORDER BY m.internal_date DESC LIMIT 1
      ) inbound ON true
      LEFT JOIN LATERAL (
        SELECT c.tab FROM mail_messages m
        JOIN mail_classifications c ON c.message_id = m.id
        WHERE m.thread_id = t.id AND ${isInbound(labelsOf("m"))} AND NOT m.delivery_report
        ORDER BY m.internal_date DESC LIMIT 1
      ) classified ON true
      LEFT JOIN mail_drafts d ON d.thread_id = t.id
      WHERE ${scope}
      ORDER BY t.last_message_at DESC, t.id`
    )
    .then((result) => result.rows);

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

type StoredThreadRows = Awaited<ReturnType<typeof storedThreads>>;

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
    return threads.map((row): OpenedThread => {
      const latest = latestOf.get(row.id);
      const inboundFrom = inboundOf.get(row.id)?.fromAddress ?? null;
      const firstTo =
        latest === undefined
          ? undefined
          : parseAddressList(latest.toAddress)[0];
      const ownerSentLast =
        row.latest_sent &&
        latest !== undefined &&
        addressesSomeoneElse(latest, row.account_email);
      return {
        facts: {
          id: row.id,
          account_id: row.accountId,
          subject: row.subject,
          snippet: row.snippet,
          last_message_at: row.last_message_at,
          owner_sent_last_at: ownerSentLast ? row.latest_internal_date : null,
          counterpart_from:
            inboundFrom ??
            (firstTo === undefined ? "" : formatAddress(firstTo)),
          classified_tab: row.classified_tab,
          ...draftFacts(row.draft_id, draftOf),
          label_ids: row.label_ids,
          message_count: row.message_count,
          unread: row.unread,
          sorting: row.sorting,
        },
        inboundSender: inboundFrom === null ? null : senderEmail(inboundFrom),
        waitedAddress: row.latest_sent && firstTo ? firstTo.email : null,
      };
    });
  });

const overrideKey = (accountId: string, email: string) =>
  `${accountId}/${email.toLowerCase()}`;

const senderActions = (
  db: Db,
  sealed: SealedTablesShape,
  threads: readonly OpenedThread[]
) =>
  Effect.gen(function* () {
    const pairs = [
      ...new Map(
        threads.flatMap(({ facts, inboundSender }) =>
          inboundSender === null
            ? []
            : [
                [
                  overrideKey(facts.account_id, inboundSender),
                  { accountId: facts.account_id, sender: inboundSender },
                ] as const,
              ]
        )
      ).values(),
    ];
    if (pairs.length === 0) {
      return new Map<string, unknown>();
    }
    const matches = yield* Effect.forEach(pairs, ({ accountId, sender }) =>
      Effect.map(
        sealed.lookup(SenderOverrides, "senderLookup", accountId, sender),
        (isSender) => and(eq(senderOverride.accountId, accountId), isSender)
      )
    );
    const rows = yield* Effect.promise(() =>
      db
        .select({
          accountId: senderOverride.accountId,
          senderEmail: senderOverride.senderEmail,
          senderLookup: senderOverride.senderLookup,
          action: senderOverride.action,
        })
        .from(senderOverride)
        .where(or(...matches))
    );
    const opened = yield* sealed.open(SenderOverrides, rows);
    return new Map(
      opened.map((row) => [
        overrideKey(row.accountId, row.senderEmail),
        row.action,
      ])
    );
  });

const replyHours = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  threads: readonly OpenedThread[]
) =>
  Effect.gen(function* () {
    const addresses = [
      ...new Set(
        threads.flatMap((thread) =>
          thread.waitedAddress === null ? [] : [thread.waitedAddress]
        )
      ),
    ];
    if (addresses.length === 0) {
      return new Map<string, number | null>();
    }
    const matches = yield* Effect.forEach(addresses, (address) =>
      sealed.lookup(
        ContactEmails,
        "addressLookup",
        viewer.organizationId,
        address
      )
    );
    const rows = yield* Effect.promise(() =>
      db
        .select({
          organizationId: contactEmail.organizationId,
          userId: contactEmail.userId,
          address: contactEmail.address,
          addressLookup: contactEmail.addressLookup,
          hours: contact.typicalReplyHours,
        })
        .from(contactEmail)
        .innerJoin(contact, eq(contact.id, contactEmail.contactId))
        .where(
          and(
            eq(contactEmail.organizationId, viewer.organizationId),
            eq(contactEmail.userId, viewer.userId),
            or(...matches)
          )
        )
    );
    const opened = yield* sealed.open(ContactEmails, rows);
    return new Map(opened.map((row) => [row.address, row.hours]));
  });

const threadFacts = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  scope: SQL,
  sortSince: Date
): Effect.Effect<readonly ThreadFactsRow[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      storedThreads(db, scope, sortSince)
    );
    const threads = yield* openThreads(sealed, rows);
    const [actions, hours] = yield* Effect.all(
      [
        senderActions(db, sealed, threads),
        replyHours(db, sealed, viewer, threads),
      ],
      { concurrency: "unbounded" }
    );
    return threads.map(({ facts, inboundSender, waitedAddress }) => ({
      ...facts,
      override_action:
        inboundSender === null
          ? null
          : (actions.get(overrideKey(facts.account_id, inboundSender)) ?? null),
      typical_reply_hours:
        waitedAddress === null ? null : (hours.get(waitedAddress) ?? null),
    }));
  });

export interface ThreadWindows {
  readonly sentSince: Date;
  readonly sortSince: Date;
}

export const inboxThreadFacts = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  { sentSince, sortSince }: ThreadWindows
) =>
  threadFacts(
    db,
    sealed,
    viewer,
    sql`${viewerThreads(viewer)} AND (EXISTS (
      SELECT 1 FROM mail_messages i
      WHERE i.thread_id = t.id AND 'INBOX' = ANY(i.provider_labels)
    ) OR (${isSent(labelsOf("latest"))} AND latest.internal_date > ${sentSince}
      AND (t.archived_at IS NULL OR latest.internal_date > t.archived_at)))`,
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
    viewer,
    sql`${viewerThreads(viewer)} AND t.id = ${threadId}`,
    sortSince
  ).pipe(Effect.map((rows) => rows[0]));

export const threadFactsIn = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  threadIds: readonly string[],
  sortSince: Date
) =>
  threadIds.length === 0
    ? Effect.succeed([])
    : threadFacts(
        db,
        sealed,
        viewer,
        sql`${viewerThreads(viewer)} AND t.id IN (${sql.join(
          threadIds.map((id) => sql`${id}`),
          sql`, `
        )})`,
        sortSince
      );
