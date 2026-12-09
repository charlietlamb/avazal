import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Instant } from "../../store/event-columns";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select, storeCall } from "../../store/store-call";
import type { FeedCursor } from "./gmail-feed";

export const BoundMailbox = Schema.Struct({
  org_id: Schema.String,
  source_id: Schema.String,
  mailbox_id: Schema.String,
  user_id: Schema.String,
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

export const activeMailboxes = (db: LedgerDb) =>
  select(
    db,
    BoundMailbox,
    sql`select m.org_id, m.source_id, m.mailbox_id, m.user_id, m.email, m.labels, m.since, m.cursor_at, m.cursor_id
      from ledger.gmail_mailboxes m
      join ledger.sources s on s.org_id = m.org_id and s.id = m.source_id
      where m.state = 'active' and s.enabled
      order by m.org_id, m.source_id`
  );

export const advanceMailbox = (
  db: LedgerDb,
  row: BoundMailbox,
  from: FeedCursor | null,
  next: FeedCursor
) =>
  storeCall(() =>
    db.execute(sql`update ledger.gmail_mailboxes set cursor_at = ${next.at}, cursor_id = ${next.id}
      where org_id = ${row.org_id} and source_id = ${row.source_id} and state = 'active'
        and mailbox_id = ${row.mailbox_id} and user_id = ${row.user_id} and email = ${row.email}
        and labels = ${textArray(row.labels)}
        and cursor_at is not distinct from ${from?.at ?? null}::text
        and cursor_id is not distinct from ${from?.id ?? null}::text
      returning source_id`)
  ).pipe(Effect.map(({ rows }) => rows.length > 0));
