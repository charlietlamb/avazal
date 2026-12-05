import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { reclaimable } from "../../../db/lease-sql";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf } from "../../../store/store-call";
import {
  effectiveEdge,
  visibleRef,
  visibleSubject,
} from "../../../store/visible";
import { LinkJob, type Settled } from "../link-job";
import { ThreadStep } from "../thread-roots";

export interface JobLease {
  readonly maxAttempts: number;
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

const LATEST = Number.MAX_SAFE_INTEGER;

const SiblingRoot = Schema.Struct({
  dangling: Schema.String,
  root: Schema.String,
});

const refsOf = (orgId: string, subject: SQL) => sql`(
  select ${subject} as ref
  union all
  select e.id from ledger.events e where e.org_id = ${orgId} and e.subject = ${subject})`;

const subjectOf = (orgId: string, ref: SQL) =>
  sql`coalesce((select v.subject from ledger.events v where v.org_id = ${orgId} and v.id = ${ref}), ${ref})`;

const currentReply = (orgId: string) =>
  sql`g.org_id = ${orgId} and g.rel = 'replies_to' and g.until_seq is null
    and ${effectiveEdge("g", LATEST)} and ${visibleRef(orgId, LATEST, sql`g.from_ref`)}`;

const shownSubject = (orgId: string, subject: SQL) =>
  sql`(select ${visibleSubject(orgId, LATEST, subject)} as shown)`;

const stepOf = (orgId: string, node: SQL) => sql`(
  select case when x.shown then x.target end as parent, case when not x.shown then x.target end as dangling
  from (
    select t.subject as target,
      ${visibleRef(orgId, LATEST, sql`g.to_ref`)} and ${visibleSubject(orgId, LATEST, sql`t.subject`)} as shown, g.seq
    from ${refsOf(orgId, node)} f
    join ledger.edges g on g.org_id = ${orgId} and g.from_ref = f.ref
    cross join lateral (select ${subjectOf(orgId, sql`g.to_ref`)} as subject) t
    where ${currentReply(orgId)}
    order by shown desc, g.seq, t.subject
    limit 1
  ) x)`;

const threadWalk = (
  orgId: string,
  subjects: readonly string[],
  limit: number
) => sql`
    with recursive walk (node, parent, dangling) as (
      select s.node, r.parent, r.dangling from unnest(${textArray(subjects)}) as s(node)
      cross join lateral ${shownSubject(orgId, sql`s.node`)} v
      left join lateral ${stepOf(orgId, sql`s.node`)} r on true
      where v.shown
      union
      select w.parent, r.parent, r.dangling from walk w
      left join lateral ${stepOf(orgId, sql`w.parent`)} r on true
      where w.parent is not null
    )
    select node, parent, dangling from walk limit ${limit}`;

const readWithoutJit = (db: LedgerDb, query: SQL) =>
  db.transaction(
    async (tx) => {
      await tx.execute(sql`set local jit = off`);
      return (await tx.execute(query)).rows;
    },
    { accessMode: "read only" }
  );

export const walkThreads = async (
  db: LedgerDb,
  orgId: string,
  subjects: readonly string[],
  limit: number
) =>
  rowsOf(ThreadStep)(
    await readWithoutJit(db, threadWalk(orgId, subjects, limit))
  );

export const siblingRoots = async (
  db: LedgerDb,
  orgId: string,
  danglings: readonly string[]
) =>
  rowsOf(SiblingRoot)(
    await readWithoutJit(
      db,
      sql`
    select d.dangling, min(c.subject) as root
    from unnest(${textArray(danglings)}) as d(dangling)
    cross join lateral ${refsOf(orgId, sql`d.dangling`)} f
    join ledger.edges g on g.org_id = ${orgId} and g.to_ref = f.ref
    cross join lateral (select ${subjectOf(orgId, sql`g.from_ref`)} as subject) c
    cross join lateral ${shownSubject(orgId, sql`c.subject`)} v
    cross join lateral ${stepOf(orgId, sql`c.subject`)} r
    where ${currentReply(orgId)} and v.shown and r.parent is null and r.dangling = d.dangling
    group by d.dangling`
    )
  );

export const upsertJobs = (
  db: LedgerDb,
  orgId: string,
  linkerVersion: string,
  roots: readonly string[],
  dueAt: Date
) =>
  db.execute(sql`
    insert into ledger.link_jobs (org_id, root, linker_version, due_at)
    select ${orgId}, r.root, ${linkerVersion}, ${dueAt}::timestamptz
    from unnest(${textArray(roots)}) as r(root)
    order by r.root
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
