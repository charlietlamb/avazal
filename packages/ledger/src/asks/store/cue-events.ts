import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { WORK_REQUEST } from "../../links/extract/work-request";
import { openBody } from "../../store/event-body";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { int8Array, textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, visible, wholeOrg } from "../../store/visible";
import type { CueEvent } from "../cues/addressees";
import { workResolveTypes } from "../cues/resolve-cues";
import {
  latestOpenAsk,
  SLACK_ANSWER_WINDOW_SECONDS,
} from "./slack-channel-answers";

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
      sql`e.seq > ${after} and e.type = any(${textArray(types)})
        and not exists (select 1 from ledger.events p
          where p.org_id = e.org_id and p.logical_id = e.logical_id and p.seq < e.seq)`,
      sql`order by e.seq limit ${limit}`
    )
  );

const requestAssertion = sql`l.op = 'assert' and l.rel = 'mentions'
  and l.tier = 'extracted' and l.method = ${WORK_REQUEST}`;

export const workCueTriggers = (
  db: LedgerReader,
  orgId: string,
  { after, upTo, limit }: Window
) =>
  select(
    db,
    Schema.Struct({ seq: Schema.NumberFromString }),
    sql`select trigger.seq::text as seq from (
        select l.seq from ledger.link_log l
        where l.org_id = ${orgId} and l.seq > ${after} and l.seq <= ${upTo} and ${requestAssertion}
        union all
        select e.seq from ledger.events e
        where e.org_id = ${orgId} and e.seq > ${after} and e.seq <= ${upTo}
          and e.type = any(${textArray(workResolveTypes)})
      ) trigger order by trigger.seq limit ${limit}`
  ).pipe(Effect.map((rows) => rows.map(({ seq }) => seq)));

export const replayCueRows = (
  db: LedgerReader,
  orgId: string,
  triggers: readonly number[],
  scannedThrough: number,
  asOf: number,
  since: Date
) =>
  triggers.length === 0
    ? Effect.succeed([])
    : select(
        db,
        Schema.extend(
          CueRow,
          Schema.Struct({ requests: Schema.Array(Schema.String) })
        ),
        sql`with triggers as (
          select l.seq, l.from_ref as request, null::text as target, null::timestamptz as moved_at
          from ledger.link_log l
          where l.org_id = ${orgId} and l.seq = any(${int8Array(triggers)}) and ${requestAssertion}
          union all
          select e.seq, null::text, e.subject, e.occurred_at
          from ledger.events e
          where e.seq = any(${int8Array(triggers)}) and e.type = any(${textArray(workResolveTypes)})
            and ${visible(wholeOrg(orgId), asOf)}
        ), requests as (
          select t.seq, t.moved_at, request.from_ref
          from triggers t
          join ledger.edges request on request.org_id = ${orgId}
            and ((request.from_ref = t.request and request.seq = t.seq)
              or request.to_ref = t.target)
            and request.rel = 'mentions' and request.basis = ${WORK_REQUEST} and request.tier = 'extracted'
            and ${liveAt("request", asOf)} and ${effectiveEdge("request", asOf)}
        ), replay as (
          select candidate.id, min(request.seq) as seq, array_agg(distinct asked.id) as requests
          from requests request
          join ledger.events asked on asked.org_id = ${orgId} and asked.id = request.from_ref
            and asked.type = 'slack.message.posted'
          join ledger.asks a on a.org_id = asked.org_id and a.last_event_id = asked.id
            and a.kind = 'reply' and a.until_seq is null
          join ledger.events candidate on candidate.org_id = asked.org_id and candidate.actor = a.addressee
            and candidate.source_id = asked.source_id and candidate.key_scope = asked.key_scope
            and candidate.type = 'slack.message.posted' and candidate.subject <> asked.subject
            and candidate.seq <= ${scannedThrough} and candidate.occurred_at >= ${since}
            and candidate.occurred_at > asked.occurred_at
            and (candidate.occurred_at <= asked.occurred_at + make_interval(secs => ${SLACK_ANSWER_WINDOW_SECONDS})
              or asked.id = ${latestOpenAsk("candidate")})
            and (request.moved_at is null or candidate.occurred_at > request.moved_at)
          group by candidate.id
        )
        select ${cueColumns}, replay.seq::text as seq, replay.requests
        from replay
        join ledger.events e on e.org_id = ${orgId} and e.id = replay.id
        join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
        where ${visible(wholeOrg(orgId), asOf)}
          and not exists (select 1 from ledger.events p
            where p.org_id = e.org_id and p.logical_id = e.logical_id and p.seq < e.seq)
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
