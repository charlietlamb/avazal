import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { openBody } from "../../store/event-body";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visible } from "../../store/visible";
import type { CueEvent } from "../cues/addressees";

const CueRow = Schema.Struct({
  id: Schema.String,
  seq: Schema.NumberFromString,
  type: Schema.String,
  subject: Schema.String,
  actor: Nullable(Schema.String),
  occurred_at: Instant,
  body: Schema.Uint8ArrayFromSelf,
});
type CueRow = typeof CueRow.Type;

export interface Window {
  readonly after: number;
  readonly limit: number;
  readonly upTo: number;
}

export const cueRows = (
  db: LedgerReader,
  orgId: string,
  types: readonly string[],
  { after, upTo, limit }: Window
) =>
  select(
    db,
    CueRow,
    sql`select e.id, e.seq::text as seq, e.type, e.subject, e.actor, e.occurred_at, e.body
      from ledger.events e
      where e.seq > ${after} and e.type = any(${textArray(types)}) and ${visible(orgId, upTo)}
        and not exists (select 1 from ledger.events p
          where p.org_id = e.org_id and p.logical_id = e.logical_id and p.seq < e.seq)
      order by e.seq limit ${limit}`
  );

const cueEventOf = (orgId: string, row: CueRow) =>
  Effect.map(openBody(orgId, row.id, row.body), (opened) =>
    Option.map(
      opened,
      (body): CueEvent => ({
        id: row.id,
        type: row.type,
        subject: row.subject,
        ...(row.actor === undefined ? {} : { actor: row.actor }),
        occurredAt: row.occurred_at,
        data: body.data ?? {},
      })
    )
  );

export const openCueEvents = (orgId: string, rows: readonly CueRow[]) =>
  Effect.forEach(rows, (row) => cueEventOf(orgId, row), {
    concurrency: "unbounded",
  }).pipe(Effect.map((opened) => opened.flatMap(Option.toArray)));
