import { type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Nullable } from "./event-columns";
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

export const pendingJudgements = (
  db: LedgerDb,
  scope: WorkScope,
  subjects: readonly string[]
) =>
  select(db, PendingRow, pendingQuery(scope.orgId, subjects)).pipe(
    Effect.map((rows) => rows[0]?.pending ?? 0)
  );
