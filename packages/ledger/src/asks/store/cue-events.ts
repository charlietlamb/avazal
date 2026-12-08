import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { openBody } from "../../store/event-body";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visible, wholeOrg } from "../../store/visible";
import type { CueEvent } from "../cues/addressees";

const LATEST = Number.MAX_SAFE_INTEGER;

const CueRow = Schema.Struct({
  id: Schema.String,
  seq: Schema.NumberFromString,
  source_kind: Schema.String,
  type: Schema.String,
  subject: Schema.String,
  actor: Nullable(Schema.String),
  occurred_at: Instant,
  version_hash: Schema.Uint8ArrayFromSelf,
  body: Schema.Uint8ArrayFromSelf,
});
type CueRow = typeof CueRow.Type;

export interface OpenedCue {
  readonly event: CueEvent;
  readonly versionHash: Uint8Array;
}

export interface Window {
  readonly after: number;
  readonly limit: number;
  readonly upTo: number;
}

const cueSelect = (orgId: string, asOf: number, where: SQL, tail: SQL) =>
  sql`select e.id, e.seq::text as seq, e.type, e.subject, e.actor, e.occurred_at, e.version_hash, e.body, s.kind as source_kind
    from ledger.events e
    join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
    where ${where} and ${visible(wholeOrg(orgId), asOf)}
    ${tail}`;

export const cueRows = (
  db: LedgerReader,
  orgId: string,
  types: readonly string[],
  { after, upTo, limit }: Window
) =>
  select(
    db,
    CueRow,
    cueSelect(
      orgId,
      upTo,
      sql`e.seq > ${after} and e.type = any(${textArray(types)})
        and not exists (select 1 from ledger.events p
          where p.org_id = e.org_id and p.logical_id = e.logical_id and p.seq < e.seq)`,
      sql`order by e.seq limit ${limit}`
    )
  );

export const cueRowsById = (
  db: LedgerReader,
  orgId: string,
  ids: readonly string[]
) =>
  select(
    db,
    CueRow,
    cueSelect(orgId, LATEST, sql`e.id = any(${textArray(ids)})`, sql``)
  );

const openCue = (orgId: string, row: CueRow) =>
  Effect.map(openBody(orgId, row.id, row.body), (opened) =>
    Option.map(
      opened,
      (body): OpenedCue => ({
        event: {
          id: row.id,
          type: row.type,
          subject: row.subject,
          sourceKind: row.source_kind,
          ...(row.actor === undefined ? {} : { actor: row.actor }),
          occurredAt: row.occurred_at,
          data: body.data ?? {},
          title: body.title,
          ...(body.text === undefined ? {} : { text: body.text }),
        },
        versionHash: row.version_hash,
      })
    )
  );

export const openCues = (orgId: string, rows: readonly CueRow[]) =>
  Effect.forEach(rows, (row) => openCue(orgId, row), {
    concurrency: "unbounded",
  }).pipe(Effect.map((opened) => opened.flatMap(Option.toArray)));
