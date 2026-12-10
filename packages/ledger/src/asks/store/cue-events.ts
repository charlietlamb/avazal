import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { WORK_REQUEST } from "../../links/extract/work-request";
import { openBody } from "../../store/event-body";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, visible, wholeOrg } from "../../store/visible";
import type { CueEvent } from "../cues/addressees";
import { workResolveTypes } from "../cues/resolve-cues";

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

const cueColumns = sql`e.id, e.type, e.subject, e.actor, e.occurred_at, e.version_hash, e.body, s.kind as source_kind`;

const firstVersion = sql`not exists (select 1 from ledger.events p
  where p.org_id = e.org_id and p.logical_id = e.logical_id and p.seq < e.seq)`;

const cueSelect = (orgId: string, asOf: number, where: SQL, tail: SQL) =>
  sql`select ${cueColumns}, e.seq::text as seq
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
      sql`e.seq > ${after} and e.type = any(${textArray(types)}) and ${firstVersion}`,
      sql`order by e.seq limit ${limit}`
    )
  );

export const replayCueRows = (
  db: LedgerReader,
  orgId: string,
  { after, upTo }: Window,
  since: Date
) =>
  select(
    db,
    CueRow,
    sql`with triggers as (
        select l.seq, l.from_ref as request, null::text as target, null::timestamptz as moved_at
        from ledger.link_log l
        where l.org_id = ${orgId} and l.seq > ${after} and l.seq <= ${upTo}
          and l.op = 'assert' and l.rel = 'mentions' and l.tier = 'extracted' and l.method = ${WORK_REQUEST}
        union all
        select e.seq, null::text, e.subject, e.occurred_at
        from ledger.events e
        where e.org_id = ${orgId} and e.seq > ${after} and e.seq <= ${upTo}
          and e.type = any(${textArray(workResolveTypes)}) and ${visible(wholeOrg(orgId), upTo)}
      ), replay as (
        select candidate.id, min(t.seq) as seq
        from triggers t
        join ledger.edges request on request.org_id = ${orgId}
          and ((request.from_ref = t.request and request.seq = t.seq) or request.to_ref = t.target)
          and request.rel = 'mentions' and request.basis = ${WORK_REQUEST} and request.tier = 'extracted'
          and ${liveAt("request", upTo)} and ${effectiveEdge("request", upTo)}
        join ledger.asks a on a.org_id = request.org_id and a.last_event_id = request.from_ref
          and a.kind = 'reply' and a.until_seq is null
        join ledger.events asked on asked.org_id = a.org_id and asked.id = a.last_event_id
          and asked.type = 'slack.message.posted'
        join ledger.events candidate on candidate.org_id = asked.org_id and candidate.actor = a.addressee
          and candidate.source_id = asked.source_id and candidate.key_scope = asked.key_scope
          and candidate.type = 'slack.message.posted' and candidate.subject <> asked.subject
          and candidate.seq <= ${after} and candidate.occurred_at >= ${since}
          and candidate.occurred_at > greatest(asked.occurred_at, t.moved_at)
        group by candidate.id
      )
      select ${cueColumns}, replay.seq::text as seq
      from replay
      join ledger.events e on e.org_id = ${orgId} and e.id = replay.id
      join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
      where ${visible(wholeOrg(orgId), upTo)} and ${firstVersion}
      order by replay.seq, e.seq`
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
