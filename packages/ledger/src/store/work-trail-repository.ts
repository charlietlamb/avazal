import { type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { MAX_WORK_EVENTS } from "../schema/work-get";
import { EventRow, eventColumns, Nullable } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { textArray } from "./pg-array";
import { select } from "./store-call";
import {
  effectiveEdge,
  liveAt,
  nativeReply,
  probe,
  SLACK_CHANNEL_REPLY,
} from "./visible";
import type { WorkScope } from "./work-repository";

const Text = Schema.String;
const Confidence = Nullable(Schema.Number);

const LinkRow = Schema.Struct({
  from: Text,
  to: Text,
  rel: Text,
  tier: Text,
  basis: Text,
  confidence: Confidence,
});

const WorkEventRow = Schema.Struct({
  ...EventRow.fields,
  total: Schema.Number,
});

export const workEvents = (
  db: LedgerDb,
  scope: WorkScope,
  subjects: readonly string[],
  {
    skip,
    anchor,
  }: {
    readonly skip?: number | undefined;
    readonly anchor?: string | undefined;
  } = {}
) => {
  const { orgId, asOfSeq } = scope;
  const range =
    skip === undefined
      ? sql`p.first_rank <= p.lead or p.last_rank <= ${MAX_WORK_EVENTS} - p.lead`
      : sql`p.first_rank > ${skip} and p.first_rank <= ${skip + MAX_WORK_EVENTS}`;
  return select(
    db,
    WorkEventRow,
    sql`
    with direct as materialized (
      select e.id from ledger.events e
      where e.org_id = ${orgId} and e.subject = any(${textArray(subjects)})
    ), candidates as (
      select id from direct
      union
      select r.from_ref from ledger.edges r
      where r.org_id = ${orgId} and r.rel = 'replies_to'
        and r.to_ref = any(${textArray(subjects)}) and ${nativeReply("r")}
        and ${liveAt("r", asOfSeq)} and ${effectiveEdge("r", asOfSeq)}
      union
      select r.from_ref from direct d
      join ledger.edges r on r.org_id = ${orgId} and r.rel = 'replies_to' and r.to_ref = d.id
      where r.basis = ${SLACK_CHANNEL_REPLY} and ${liveAt("r", asOfSeq)}
        and ${effectiveEdge("r", asOfSeq)} and ${probe.visibleEvent(scope, asOfSeq, sql`d.id`)}
    ), ranked as (
      select e.id, e.subject, count(*) over ()::int as total,
        row_number() over (order by e.occurred_at, e.id) as first_rank,
        row_number() over (order by e.occurred_at desc, e.id desc) as last_rank
      from ledger.events e
      where e.id in (select id from candidates) and ${probe.visible(scope, asOfSeq)}
    ), picked as (
      select r.*, least(coalesce(min(r.first_rank) filter (where r.subject = ${anchor ?? null}) over (), 1), ${MAX_WORK_EVENTS / 2}) as lead
      from ranked r
    )
    select ${eventColumns(scope, asOfSeq)}, p.total from picked p
    join ledger.events e on e.org_id = ${orgId} and e.id = p.id
    where ${range}
    order by e.occurred_at, e.id`
  ).pipe(Effect.map((rows) => ({ rows, total: rows[0]?.total ?? 0 })));
};

export const workLinks = (
  db: LedgerDb,
  scope: WorkScope,
  subjects: readonly string[]
) => {
  const { orgId, asOfSeq } = scope;
  const memberEvent = (ref: SQL) =>
    sql`exists (select 1 from ledger.events e where e.id = ${ref} and e.subject = any(${textArray(subjects)}) and ${probe.visible(scope, asOfSeq)})`;
  return select(
    db,
    LinkRow,
    sql`
    select g.from_ref as from, g.to_ref as to, g.rel, g.tier, g.basis, g.confidence
    from ledger.edges g
    where g.org_id = ${orgId} and (g.rel <> 'replies_to' or ${nativeReply("g")} or g.basis = ${SLACK_CHANNEL_REPLY})
      and ${liveAt("g", asOfSeq)} and ${effectiveEdge("g", asOfSeq)}
      and (
        ((g.from_ref = any(${textArray(subjects)}) or ${memberEvent(sql`g.from_ref`)})
          and ${probe.visibleRef(scope, asOfSeq, sql`g.to_ref`)})
        or (g.from_ref is distinct from g.event_id
          and (g.to_ref = any(${textArray(subjects)}) or ${memberEvent(sql`g.to_ref`)})
          and ${probe.visibleRef(scope, asOfSeq, sql`g.from_ref`)}))
    order by g.seq, g.key`
  );
};
