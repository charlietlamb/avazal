import { lookupMatch, termsMatch } from "@avazal/crypto/blind-sql";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import type { ScopedKeyring } from "@avazal/crypto/scoped-keyring";
import { parseSearchQuery } from "@avazal/crypto/search-query";
import type { Database } from "@avazal/db/client";
import { mailMessage } from "@avazal/db/schema";
import {
  addressTag,
  messageCells,
  messageRowId,
  senderEmail,
} from "@avazal/mail/sealed-rows";
import type { Session } from "@avazal/schema/mail";
import { parseAddressList } from "@avazal/schema/recipient";
import { and, eq, ne, sql } from "drizzle-orm";
import { Effect } from "effect";

type Db = typeof Database.Service;

const ANY_QUERY = parseSearchQuery("");
const SENT_CANDIDATES = 20;

export interface SpamCandidateRow {
  readonly known: boolean;
  readonly labels: readonly string[];
  readonly received_at: Date;
  readonly sender: string;
  readonly thread_id: string;
}

interface StoredSpamRow {
  readonly account_id: string;
  readonly from_address: Uint8Array;
  readonly labels: readonly string[];
  readonly provider_message_id: string;
  readonly received_at: Date;
  readonly thread_id: string;
}

const latestSpam = (db: Db, viewer: Session, since: Date) =>
  db
    .execute<StoredSpamRow & Record<string, unknown>>(
      sql`
      SELECT DISTINCT ON (s.thread_id) s.thread_id, s.account_id,
        s.provider_message_id, s.provider_labels AS labels,
        s.internal_date AS received_at, s.from_address
      FROM mail_messages s
      JOIN mail_accounts a ON a.id = s.account_id AND a.status <> 'Disconnected'
      WHERE s.organization_id = ${viewer.organizationId}
        AND a.user_id = ${viewer.userId}
        AND 'SPAM' = ANY(s.provider_labels)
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
    sql`NOT 'SPAM' = ANY(${mailMessage.providerLabels})`
  );

const heardFrom = (db: Db, keys: ScopeKeys, candidate: Candidate) =>
  db
    .select({ id: mailMessage.id })
    .from(mailMessage)
    .where(
      and(
        elsewhere(candidate),
        lookupMatch(keys, mailMessage.fromLookup, candidate.sender)
      )
    )
    .limit(1)
    .then((rows) => rows.length > 0);

const wroteTo = async (db: Db, keys: ScopeKeys, candidate: Candidate) => {
  const rows = await db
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
        sql`'SENT' = ANY(${mailMessage.providerLabels})`,
        termsMatch(keys, mailMessage.searchTerms, ANY_QUERY, [
          addressTag(candidate.sender),
        ])
      )
    )
    .limit(SENT_CANDIDATES);
  return rows.some((row) => {
    const opened = messageCells.openSome(keys, messageRowId(row), {
      toAddress: row.toAddress,
      ccAddress: row.ccAddress,
    });
    return [opened.toAddress, opened.ccAddress]
      .flatMap((list) => parseAddressList(list))
      .some((address) => address.email === candidate.sender);
  });
};

const isKnown = async (db: Db, keys: ScopeKeys, candidate: Candidate) =>
  candidate.sender !== "" &&
  ((await heardFrom(db, keys, candidate)) ||
    (await wroteTo(db, keys, candidate)));

export const spamCandidates = (
  db: Db,
  keyring: ScopedKeyring,
  viewer: Session,
  since: Date
): Effect.Effect<readonly SpamCandidateRow[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() => latestSpam(db, viewer, since));
    const keys = yield* keyring.many(rows.map((row) => row.account_id));
    return yield* Effect.promise(() =>
      Promise.all(
        rows.map(async (row) => {
          const accountKeys = keys.of(row.account_id);
          const sender = senderEmail(
            messageCells.openSome(
              accountKeys,
              messageRowId({
                accountId: row.account_id,
                providerMessageId: row.provider_message_id,
              }),
              { fromAddress: row.from_address }
            ).fromAddress
          );
          const known = await isKnown(db, accountKeys, {
            accountId: row.account_id,
            threadId: row.thread_id,
            sender,
          });
          return {
            thread_id: row.thread_id,
            labels: row.labels,
            received_at: row.received_at,
            sender,
            known,
          };
        })
      )
    );
  });
