import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { appendIdentities } from "../../links/store/identity-repository";
import { ActorKey } from "../../schema/envelope";
import type { PersonId } from "../../schema/ids";
import { hashedId } from "../../store/event-version";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select, storeCall } from "../../store/store-call";
import { NEXT_SEQ, takenSeq } from "../../store/visibility-seq";
import { seqWrite } from "../../store/watermark";
import { DEFAULT_BACKFILL_DAYS } from "../slack/targets/choice";
import { emailActor } from "./gmail-adapter";
import type { Mailbox } from "./gmail-feed";

export const GMAIL_KIND = "gmail";
const GMAIL_MAILBOX_METHOD = "gmail-mailbox";
const DAY_MS = 86_400_000;

export interface GmailActor {
  readonly orgId: string;
  readonly person: PersonId;
  readonly userId: string;
}

const Connection = Schema.Struct({
  source_id: Schema.String,
  email: Schema.String,
  labels: Schema.Array(Schema.String),
  state: Schema.Literal("active", "disconnected"),
});

export const bindGmail = (
  db: LedgerDb,
  { orgId, person, userId }: GmailActor,
  mailbox: Mailbox,
  now: Date
) => {
  const source = hashedId("src", GMAIL_KIND, orgId, mailbox.id);
  const since = new Date(now.getTime() - DEFAULT_BACKFILL_DAYS * DAY_MS);
  return storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      const { rows } =
        await tx.execute(sql`insert into ledger.sources (org_id, id, kind, name, created_by, private_to, granted_at, created_at, visibility_seq)
        values (${orgId}, ${source}, ${GMAIL_KIND}, ${`Gmail · ${mailbox.email}`}, ${userId}, ${person}, now(), now(), ${NEXT_SEQ})
        on conflict (org_id, id) do update set enabled = true, name = excluded.name, private_to = excluded.private_to,
          visibility_seq = case when ledger.sources.enabled then ledger.sources.visibility_seq else excluded.visibility_seq end
        returning visibility_seq::text as seq`);
      await tx.execute(sql`insert into ledger.gmail_mailboxes (org_id, source_id, mailbox_id, user_id, email, since, state)
        values (${orgId}, ${source}, ${mailbox.id}, ${userId}, ${mailbox.email.toLowerCase()}, ${since.toISOString()}::timestamptz, 'active')
        on conflict (org_id, source_id) do update set state = 'active', email = excluded.email, user_id = excluded.user_id`);
      return { seq: takenSeq(rows), result: source };
    })
  ).pipe(
    Effect.tap(() =>
      storeCall(() =>
        appendIdentities(db, orgId, [
          {
            actor: ActorKey.make(emailActor(mailbox.email)),
            personId: person,
            op: "assert",
            tier: "verified",
            confidence: 1,
            method: GMAIL_MAILBOX_METHOD,
          },
        ])
      )
    ),
    Effect.withSpan("GmailConnections.bind")
  );
};

export const disconnectGmail = (
  db: LedgerDb,
  orgId: string,
  sourceId: string
) =>
  storeCall(() =>
    seqWrite(db, orgId, async (tx) => {
      const { rows: gone } =
        await tx.execute(sql`update ledger.gmail_mailboxes set state = 'disconnected'
        where org_id = ${orgId} and source_id = ${sourceId} and state = 'active' returning source_id`);
      const { rows } =
        await tx.execute(sql`update ledger.sources set enabled = false, visibility_seq = ${NEXT_SEQ}
        where org_id = ${orgId} and id = ${sourceId} and enabled and ${gone.length > 0}
        returning visibility_seq::text as seq`);
      return { seq: takenSeq(rows), result: gone.length > 0 };
    })
  ).pipe(Effect.withSpan("GmailConnections.disconnect"));

export const gmailConnections = (db: LedgerDb, orgId: string) =>
  select(
    db,
    Connection,
    sql`select source_id, email, labels, state from ledger.gmail_mailboxes where org_id = ${orgId}`
  ).pipe(Effect.withSpan("GmailConnections.list"));

export const setGmailLabels = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  labels: readonly string[]
) =>
  storeCall(() =>
    db.execute(sql`update ledger.gmail_mailboxes
      set labels = ${textArray(labels)}, cursor_at = null, cursor_id = null
      where org_id = ${orgId} and source_id = ${sourceId} returning source_id`)
  ).pipe(
    Effect.map(({ rows }) => rows.length > 0),
    Effect.withSpan("GmailConnections.setLabels")
  );
