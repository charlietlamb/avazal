import { type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { MAX_WORK_EVENTS } from "../schema/work-get";
import { EventRow, eventColumns, Nullable } from "./event-columns";
import type { LedgerDb, LedgerReader } from "./ledger-db";
import { textArray } from "./pg-array";
import { select, selectOne } from "./store-call";
import { type Audience, effectiveEdge, liveAt, probe } from "./visible";
import { headlineColumns, headlineJoin } from "./work-headline-repository";
import { pinnedItems } from "./work-pinned";
import { populated, visibleWorkMember } from "./work-populated";
import { WorkRow } from "./work-row";

export interface WorkScope extends Audience {
  readonly asOfSeq: number;
  readonly orgId: string;
}

const Text = Schema.String;
const Confidence = Nullable(Schema.Number);

const MemberRow = Schema.Struct({
  subject: Text,
  kind: Text,
  via: Nullable(Text),
  confidence: Confidence,
});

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

export const PendingRow = Schema.Struct({ pending: Schema.Number });

export const pendingQuery = (orgId: string, subjects: readonly string[]) => sql`
  select count(*)::int as pending from ledger.link_jobs j
  where j.org_id = ${orgId} and j.root = any(${textArray(subjects)}) and j.state in ('pending', 'leased')`;

const MAX_MERGE_HOPS = 16;

const workOfSubject = (scope: WorkScope, subject: string) =>
  sql`select m.work_id from ledger.work_members m
    where m.org_id = ${scope.orgId} and m.subject = ${subject} and m.kind = 'part_of' and ${visibleWorkMember(scope)}`;

const workOfRef = (scope: WorkScope, ref: string) => {
  if (ref.startsWith("wrk_")) {
    return sql`with recursive chain as (
        select w.id, w.merged_into, 0 as hops from ${pinnedItems(scope)} w where w.id = ${ref}
        union all
        select w.id, w.merged_into, c.hops + 1 from ${pinnedItems(scope)} w
        join chain c on w.id = c.merged_into where c.hops < ${MAX_MERGE_HOPS}
      ) select id as work_id from chain where merged_into is null`;
  }
  if (ref.startsWith("evt_")) {
    return sql`select m.work_id from ledger.events e
      join ledger.work_members m on m.org_id = e.org_id and m.subject = e.subject and m.kind = 'part_of' and ${liveAt("m", scope.asOfSeq)}
      where e.id = ${ref} and ${probe.visible(scope, scope.asOfSeq)}`;
  }
  return workOfSubject(scope, ref);
};

const visibleWork = (
  db: LedgerReader,
  scope: WorkScope,
  where: SQL,
  allowMerged = false
) =>
  selectOne(
    db,
    WorkRow,
    sql`
    select w.id, w.state, ${probe.visibleAnchor(scope, scope.asOfSeq, sql`w.anchor`)} as anchor, w.merged_into, w.opened_at, w.last_at,
      ${headlineColumns}
    from ${pinnedItems(scope)} w
    ${headlineJoin(scope, scope.asOfSeq)}
    where w.org_id = ${scope.orgId} and ${where}
      and (${populated(scope)}
        ${allowMerged ? sql`or (w.merged_into is not null and ${probe.visibleSubject(scope, scope.asOfSeq, sql`w.anchor`)})` : sql.empty()})`
  );

export const findWork = (db: LedgerReader, scope: WorkScope, ref: string) =>
  visibleWork(db, scope, sql`w.id in (${workOfRef(scope, ref)})`);

export const findWorkById = (db: LedgerReader, scope: WorkScope, id: string) =>
  visibleWork(db, scope, sql`w.id = ${id}`, true);

export const workMembers = (
  db: LedgerReader,
  scope: WorkScope,
  workId: string
) =>
  select(
    db,
    MemberRow,
    sql`
    select m.subject, m.kind, encode(m.via_key, 'hex') as via, m.confidence
    from ledger.work_members m
    where m.org_id = ${scope.orgId} and m.work_id = ${workId} and ${liveAt("m", scope.asOfSeq)}
      and ${probe.visibleSubject(scope, scope.asOfSeq, sql`m.subject`)}
    order by m.subject, m.kind`
  );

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
    with candidates as (
      select e.id from ledger.events e
      where e.org_id = ${orgId} and e.subject = any(${textArray(subjects)})
      union
      select r.from_ref from ledger.edges r
      where r.org_id = ${orgId} and r.rel = 'replies_to'
        and r.to_ref = any(${textArray(subjects)}) and ${liveAt("r", asOfSeq)}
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
    where g.org_id = ${orgId} and ${liveAt("g", asOfSeq)} and ${effectiveEdge("g", asOfSeq)}
      and (
        ((g.from_ref = any(${textArray(subjects)}) or ${memberEvent(sql`g.from_ref`)})
          and ${probe.visibleRef(scope, asOfSeq, sql`g.to_ref`)})
        or (g.origin = 'envelope' and g.from_ref <> g.event_id
          and (g.to_ref = any(${textArray(subjects)}) or ${memberEvent(sql`g.to_ref`)})
          and ${probe.visibleRef(scope, asOfSeq, sql`g.from_ref`)}))
    order by g.seq, g.key`
  );
};

export const pendingJudgements = (
  db: LedgerDb,
  scope: WorkScope,
  subjects: readonly string[]
) =>
  select(db, PendingRow, pendingQuery(scope.orgId, subjects)).pipe(
    Effect.map((rows) => rows[0]?.pending ?? 0)
  );
