import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailMessage } from "@avazal/db/schema";
import {
  hasLabel,
  isSent,
} from "@avazal/mail/repositories/messages/provider-labels";
import {
  addressTag,
  MailMessages,
  senderEmail,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { parseSearchQuery } from "@avazal/schema/search/query";
import { and, eq, ne, sql } from "drizzle-orm";
import { Effect } from "effect";
import type { SpamCandidateRow } from "../../domain/labels/spam-rescue";

type Db = typeof Database.Service;

const ANY_QUERY = parseSearchQuery("");
const SENT_CANDIDATES = 20;
const SPAM_LOOKUP_CONCURRENCY = 4;

interface StoredSpamRow {
  readonly accountId: string;
  readonly fromAddress: Uint8Array;
  readonly labels: readonly string[];
  readonly providerMessageId: string;
  readonly received_at: Date;
  readonly thread_id: string;
}

const latestSpam = (db: Db, viewer: Session, since: Date) =>
  db
    .execute<StoredSpamRow & Record<string, unknown>>(
      sql`
      SELECT DISTINCT ON (s.thread_id) s.thread_id,
        s.account_id AS "accountId",
        s.provider_message_id AS "providerMessageId",
        s.provider_labels AS labels, s.internal_date AS received_at,
        s.from_address AS "fromAddress"
      FROM mail_messages s
      JOIN mail_accounts a ON a.id = s.account_id AND a.status <> 'Disconnected'
      WHERE s.organization_id = ${viewer.organizationId}
        AND a.user_id = ${viewer.userId}
        AND ${hasLabel(sql`s.provider_labels`, "SPAM")}
        AND s.internal_date > ${since}
      ORDER BY s.thread_id, s.internal_date DESC`
    )
    .then((result) => result.rows);

interface Candidate {
  readonly accountId: string;
  readonly sender: string;
  readonly threadId: string;
}

const elsewhere = (candidate: Candidate) =>
  and(
    eq(mailMessage.accountId, candidate.accountId),
    ne(mailMessage.threadId, candidate.threadId),
    sql`NOT ${hasLabel(mailMessage.providerLabels, "SPAM")}`
  );

const heardFrom = (db: Db, sealed: SealedTablesShape, candidate: Candidate) =>
  Effect.flatMap(
    sealed.lookup(
      MailMessages,
      "fromLookup",
      candidate.accountId,
      candidate.sender
    ),
    (fromSender) =>
      Effect.promise(() =>
        db
          .select({ id: mailMessage.id })
          .from(mailMessage)
          .where(and(elsewhere(candidate), fromSender))
          .limit(1)
      )
  ).pipe(Effect.map((rows) => rows.length > 0));

const wroteTo = (db: Db, sealed: SealedTablesShape, candidate: Candidate) =>
  sealed
    .match(MailMessages, candidate.accountId, ANY_QUERY, [
      addressTag(candidate.sender),
    ])
    .pipe(
      Effect.flatMap((written) =>
        Effect.promise(() =>
          db
            .select({
              accountId: mailMessage.accountId,
              providerMessageId: mailMessage.providerMessageId,
              toAddress: mailMessage.toAddress,
              ccAddress: mailMessage.ccAddress,
            })
            .from(mailMessage)
            .where(
              and(
                elsewhere(candidate),
                isSent(mailMessage.providerLabels),
                written
              )
            )
            .limit(SENT_CANDIDATES)
        )
      ),
      Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
      Effect.map((rows) =>
        rows.some((row) =>
          [row.toAddress, row.ccAddress]
            .flatMap((list) => parseAddressList(list))
            .some((address) => address.email === candidate.sender)
        )
      )
    );

const isKnown = (db: Db, sealed: SealedTablesShape, candidate: Candidate) =>
  candidate.sender === ""
    ? Effect.succeed(false)
    : Effect.flatMap(heardFrom(db, sealed, candidate), (heard) =>
        heard ? Effect.succeed(true) : wroteTo(db, sealed, candidate)
      );

export const spamCandidates = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  since: Date
): Effect.Effect<readonly SpamCandidateRow[]> =>
  Effect.promise(() => latestSpam(db, viewer, since)).pipe(
    Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
    Effect.flatMap((rows) =>
      Effect.forEach(
        rows,
        (row) => {
          const sender = senderEmail(row.fromAddress);
          return Effect.map(
            isKnown(db, sealed, {
              accountId: row.accountId,
              threadId: row.thread_id,
              sender,
            }),
            (known) => ({
              thread_id: row.thread_id,
              labels: row.labels,
              received_at: row.received_at,
              sender,
              known,
            })
          );
        },
        { concurrency: SPAM_LOOKUP_CONCURRENCY }
      )
    )
  );
