import { sql } from "drizzle-orm";
import { reclaimable } from "../../../db/lease-sql";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf } from "../../../store/store-call";
import { effectiveEdge, liveAt, visibleRef } from "../../../store/visible";
import { LinkJob, type Settled } from "../link-job";

export interface JobLease {
  readonly maxAttempts: number;
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

const LATEST = Number.MAX_SAFE_INTEGER;
const MAX_HOPS = 8;

const parentOf = (orgId: string) => sql`(
  select coalesce((select v.subject from ledger.events v where v.org_id = g.org_id and v.id = g.to_ref), g.to_ref)
  from ledger.edges g
  where g.org_id = ${orgId} and g.rel = 'replies_to'
    and ${liveAt("g", LATEST)} and ${effectiveEdge("g", LATEST)}
    and (g.from_ref = c.root or g.from_ref in (
      select e.id from ledger.events e where e.org_id = ${orgId} and e.subject = c.root))
    and ${visibleRef(orgId, LATEST, sql`g.from_ref`)} and ${visibleRef(orgId, LATEST, sql`g.to_ref`)}
  order by g.seq limit 1)`;

export const markDirty = (
  db: LedgerDb,
  orgId: string,
  linkerVersion: string,
  subjects: readonly string[],
  dueAt: Date
) =>
  db.execute(sql`
    with recursive chain (subject, root, hops) as (
      select s.subject, s.subject, 0 from unnest(${textArray(subjects)}) as s(subject)
      union all
      select c.subject, p.parent, c.hops + 1 from chain c
      cross join lateral (select ${parentOf(orgId)} as parent) p
      where p.parent is not null and p.parent <> c.root and c.hops < ${MAX_HOPS}
    ),
    tops as (select distinct on (subject) root from chain order by subject, hops desc)
    insert into ledger.link_jobs (org_id, root, linker_version, due_at)
    select distinct ${orgId}, root, ${linkerVersion}, ${dueAt}::timestamptz from tops
    on conflict (org_id, root, linker_version) do update
    set due_at = greatest(ledger.link_jobs.due_at, excluded.due_at), state = 'pending',
      reason = null, attempts = 0, lease_until = null, lease_token = null`);

export const claimJobs = async (
  db: LedgerDb,
  limit: number,
  lease: JobLease
) => {
  const { rows } = await db.execute(sql`
    update ledger.link_jobs j
    set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = j.attempts + 1
    where (j.org_id, j.root, j.linker_version) in (
      select org_id, root, linker_version from ledger.link_jobs
      where ${reclaimable(lease.now, lease.maxAttempts)} and due_at <= ${lease.now}
      order by due_at limit ${limit}
      for update skip locked
    )
    returning j.org_id as "orgId", j.root, j.linker_version as "linkerVersion"`);
  return rowsOf(LinkJob)(rows);
};

export const finishJob = (
  db: LedgerDb,
  job: LinkJob,
  token: string,
  settled: Settled
) =>
  db.execute(sql`
    update ledger.link_jobs
    set state = ${settled._tag},
      reason = ${settled._tag === "skipped" ? settled.reason : null},
      done_seq = ${settled._tag === "done" ? settled.doneSeq : null},
      lease_until = null, lease_token = null
    where org_id = ${job.orgId} and root = ${job.root}
      and linker_version = ${job.linkerVersion} and lease_token = ${token}`);
