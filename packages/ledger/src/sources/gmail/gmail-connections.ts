import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { appendIdentities } from "../../links/store/identity-repository";
import { ActorKey } from "../../schema/envelope";
import type { PersonId } from "../../schema/ids";
import { Instant } from "../../store/event-columns";
import { hashedId } from "../../store/event-version";
import type { LedgerDb } from "../../store/ledger-db";
import { select, storeCall } from "../../store/store-call";
import { DEFAULT_BACKFILL_DAYS } from "../slack/targets/choice";
import { emailActor } from "./gmail-adapter";
import type { FeedCursor, Mailbox } from "./gmail-feed";

export const GMAIL_KIND = "gmail";
const GMAIL_MAILBOX_METHOD = "gmail-mailbox";
const DAY_MS = 86_400_000;

export interface GmailActor {
  readonly orgId: string;
  readonly person: PersonId;
  readonly userId: string;
}

export const BoundMailbox = Schema.Struct({
  org_id: Schema.String,
  source_id: Schema.String,
  mailbox_id: Schema.String,
  email: Schema.String,
  labels: Schema.Array(Schema.String),
  since: Instant,
  cursor_at: Schema.NullOr(Schema.String),
  cursor_id: Schema.NullOr(Schema.String),
});
export type BoundMailbox = typeof BoundMailbox.Type;

export const cursorOf = (row: BoundMailbox): FeedCursor | null =>
  row.cursor_at === null || row.cursor_id === null
    ? null
    : { at: row.cursor_at, id: row.cursor_id };

export const bindGmail = (
  db: LedgerDb,
  { orgId, person, userId }: GmailActor,
  mailbox: Mailbox,
  now: Date
) => {
  const source = hashedId("src", GMAIL_KIND, orgId, mailbox.id);
  const since = new Date(now.getTime() - DEFAULT_BACKFILL_DAYS * DAY_MS);
  return storeCall(() =>
    db.transaction(async (tx) => {
      await tx.execute(sql`insert into ledger.sources (org_id, id, kind, name, created_by, private_to, granted_at, created_at)
        values (${orgId}, ${source}, ${GMAIL_KIND}, ${`Gmail · ${mailbox.email}`}, ${userId}, ${person}, now(), now())
        on conflict (org_id, id) do update set enabled = true, name = excluded.name, private_to = excluded.private_to`);
      await tx.execute(sql`insert into ledger.gmail_mailboxes (org_id, source_id, mailbox_id, user_id, email, since, state)
        values (${orgId}, ${source}, ${mailbox.id}, ${userId}, ${mailbox.email.toLowerCase()}, ${since.toISOString()}::timestamptz, 'active')
        on conflict (org_id, source_id) do update set state = 'active', email = excluded.email, user_id = excluded.user_id`);
      return source;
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
  { orgId, userId }: GmailActor,
  sourceId: string
) =>
  storeCall(() =>
    db.execute(sql`with gone as (
        update ledger.gmail_mailboxes set state = 'disconnected'
        where org_id = ${orgId} and source_id = ${sourceId} and user_id = ${userId}
        returning org_id, source_id
      )
      update ledger.sources s set enabled = false
      from gone where s.org_id = gone.org_id and s.id = gone.source_id
      returning s.id`)
  ).pipe(
    Effect.map(({ rows }) => rows.length > 0),
    Effect.withSpan("GmailConnections.disconnect")
  );

export const activeMailboxes = (db: LedgerDb) =>
  select(
    db,
    BoundMailbox,
    sql`select m.org_id, m.source_id, m.mailbox_id, m.email, m.labels, m.since, m.cursor_at, m.cursor_id
      from ledger.gmail_mailboxes m
      join ledger.sources s on s.org_id = m.org_id and s.id = m.source_id
      where m.state = 'active' and s.enabled
      order by m.org_id, m.source_id`
  );

export const advanceMailbox = (
  db: LedgerDb,
  row: BoundMailbox,
  next: FeedCursor
) =>
  storeCall(() =>
    db.execute(sql`update ledger.gmail_mailboxes set cursor_at = ${next.at}, cursor_id = ${next.id}
      where org_id = ${row.org_id} and source_id = ${row.source_id}`)
  );
