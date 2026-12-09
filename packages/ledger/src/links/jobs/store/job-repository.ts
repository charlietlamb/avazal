import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { reclaimable } from "../../../db/lease-sql";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf } from "../../../store/store-call";
import {
  effectiveEdge,
  nativeReply,
  visibleRef,
  visibleSubject,
  wholeOrg,
} from "../../../store/visible";
import { LinkJob, type Settled } from "../link-job";
import type { Settlement } from "../settlement";
import { ThreadRow } from "../thread-roots";
import { versionBefore } from "./version-order";

export interface JobLease {
  readonly maxAttempts: number;
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

export interface JobWrite {
  readonly dueAt: Date;
  readonly linkerVersion: string;
  readonly orgId: string;
  readonly over: readonly string[];
  readonly roots: readonly string[];
  readonly stale: readonly string[];
}

const LATEST = Number.MAX_SAFE_INTEGER;

const refsOf = (orgId: string, subject: SQL) => sql`(
  select ${subject} as ref
  union all
  select e.id from ledger.events e where e.org_id = ${orgId} and e.subject = ${subject})`;

const subjectOf = (orgId: string, ref: SQL) =>
  sql`coalesce((select v.subject from ledger.events v where v.org_id = ${orgId} and v.id = ${ref}), ${ref})`;

const currentReply = (orgId: string) =>
  sql`g.org_id = ${orgId} and g.rel = 'replies_to' and g.until_seq is null
    and ${effectiveEdge("g", LATEST)} and ${visibleRef(wholeOrg(orgId), LATEST, sql`g.from_ref`)}`;

const shownSubject = (orgId: string, subject: SQL) =>
  sql`(select ${visibleSubject(wholeOrg(orgId), LATEST, subject)} as shown)`;

const stepOf = (orgId: string, node: SQL, native: boolean) => sql`(
  select case when x.shown then x.target end as parent, case when not x.shown then x.target end as dangling
  from (
    select t.subject as target,
      ${visibleRef(wholeOrg(orgId), LATEST, sql`g.to_ref`)} and ${visibleSubject(wholeOrg(orgId), LATEST, sql`t.subject`)} as shown, g.seq
    from ${refsOf(orgId, node)} f
    join ledger.edges g on g.org_id = ${orgId} and g.from_ref = f.ref
    cross join lateral (select ${subjectOf(orgId, sql`g.to_ref`)} as subject) t
    where ${currentReply(orgId)} ${native ? sql`and ${nativeReply("g")}` : sql.empty()}
    order by shown desc, g.seq, t.subject
    limit 1
  ) x)`;

export const threadRows = async (
  tx: LedgerTx,
  orgId: string,
  subjects: readonly string[],
  cap: number,
  native = false
) => {
  const { rows } = await tx.execute(sql`
    with recursive walk (node, parent, dangling) as (
      select s.node, r.parent, r.dangling from unnest(${textArray(subjects)}) as s(node)
      cross join lateral ${shownSubject(orgId, sql`s.node`)} v
      left join lateral ${stepOf(orgId, sql`s.node`, native)} r on true
      where v.shown
      union
      select w.parent, r.parent, r.dangling from walk w
      left join lateral ${stepOf(orgId, sql`w.parent`, native)} r on true
      where w.parent is not null
    ),
    steps as (select node, parent, dangling from walk limit ${cap + 1}),
    siblings as (
      select c.subject as node, d.dangling, not d.shown as gone
      from (
        select distinct s.dangling, ${visibleSubject(wholeOrg(orgId), LATEST, sql`s.dangling`)} as shown
        from steps s where s.dangling is not null
      ) d
      cross join lateral ${refsOf(orgId, sql`d.dangling`)} f
      join ledger.edges g on g.org_id = ${orgId} and g.to_ref = f.ref
      cross join lateral (select ${subjectOf(orgId, sql`g.from_ref`)} as subject) c
      cross join lateral ${shownSubject(orgId, sql`c.subject`)} v
      cross join lateral ${stepOf(orgId, sql`c.subject`, native)} r
      where ${currentReply(orgId)} ${native ? sql`and ${nativeReply("g")}` : sql.empty()} and v.shown and r.parent is null and r.dangling = d.dangling
      limit ${cap + 1}
    )
    select 'step' as kind, node, parent, dangling, null::boolean as gone from steps
    union all
    select 'sibling', node, null, dangling, gone from siblings`);
  return rowsOf(ThreadRow)(rows);
};

const ofJobs = (write: JobWrite, roots: readonly string[]) =>
  sql`org_id = ${write.orgId} and linker_version = ${write.linkerVersion} and root = any(${textArray(roots)})`;

export const stillLeased = async (
  db: LedgerDb,
  job: LinkJob,
  token: string
) => {
  const { rows } = await db.execute(sql`
    select 1 from ledger.link_jobs
    where org_id = ${job.orgId} and root = ${job.root} and linker_version = ${job.linkerVersion}
      and state = 'leased' and lease_token = ${token}`);
  return rows.length > 0;
};

const upsertJobs = (
  tx: LedgerTx,
  write: JobWrite,
  roots: readonly string[],
  reason: "thread_too_large" | null
) =>
  tx.execute(sql`
    insert into ledger.link_jobs (org_id, root, linker_version, due_at, state, reason)
    select ${write.orgId}, r.root, ${write.linkerVersion}, ${write.dueAt}::timestamptz,
      ${reason === null ? "pending" : "failed"}, ${reason}
    from unnest(${textArray(roots)}) as r(root)
    order by r.root
    on conflict (org_id, root, linker_version) do update
    set due_at = greatest(ledger.link_jobs.due_at, excluded.due_at), state = excluded.state,
      reason = excluded.reason, error = null, attempts = 0, lease_until = null, lease_token = null`);

export const writeJobs = async (tx: LedgerTx, write: JobWrite) => {
  await tx.execute(sql`
    select 1 from ledger.link_jobs
    where ${ofJobs(write, [...write.roots, ...write.stale, ...write.over])}
    order by root for update`);
  await tx.execute(
    sql`delete from ledger.link_jobs where ${ofJobs(write, write.stale)}`
  );
  await upsertJobs(tx, write, write.roots, null);
  await upsertJobs(tx, write, write.over, "thread_too_large");
};

export const claimJobs = async (
  db: LedgerDb,
  limit: number,
  version: string,
  lease: JobLease
) => {
  const { rows } = await db.execute(sql`
    update ledger.link_jobs j
    set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = j.attempts + 1,
      started_at = ${lease.now}, finished_at = null
    where (j.org_id, j.root, j.linker_version) in (
      select org_id, root, linker_version from ledger.link_jobs
      where linker_version = ${version} and ${reclaimable(lease.now, lease.maxAttempts)} and due_at <= ${lease.now}
      order by due_at limit ${limit}
      for update skip locked
    )
    returning j.org_id as "orgId", j.root, j.linker_version as "linkerVersion"`);
  return rowsOf(LinkJob)(rows);
};

export const supersedeOlderJobs = (db: LedgerDb, version: string, now: Date) =>
  db.execute(sql`
    update ledger.link_jobs
    set state = 'skipped', reason = 'superseded', lease_until = null, lease_token = null
    where due_at <= ${now}
      and (state = 'pending' or (state = 'leased' and lease_until < ${now}))
      and ${versionBefore(sql`linker_version`, sql`${version}`)}`);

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
      done_seq = ${settled._tag === "done" ? settled.doneSeq : null}, error = null, finished_at = now(),
      lease_until = null, lease_token = null
    where org_id = ${job.orgId} and root = ${job.root}
      and linker_version = ${job.linkerVersion} and lease_token = ${token}`);

const ofJob = (job: LinkJob, token: string) =>
  sql`org_id = ${job.orgId} and root = ${job.root} and linker_version = ${job.linkerVersion} and lease_token = ${token}`;

const Attempts = Schema.Struct({ attempts: Schema.Number });

export const lockLeased = async (tx: LedgerTx, job: LinkJob, token: string) => {
  const { rows } = await tx.execute(
    sql`select attempts from ledger.link_jobs where ${ofJob(job, token)} for update`
  );
  return rowsOf(Attempts)(rows)[0]?.attempts;
};

export const settleJob = (
  tx: LedgerTx,
  job: LinkJob,
  token: string,
  doneSeq: number,
  { state, reason, error, dueAt }: Settlement
) =>
  tx.execute(sql`
    update ledger.link_jobs
    set state = ${state}, reason = ${reason}, error = ${error}, done_seq = ${doneSeq},
      due_at = coalesce(${dueAt ?? null}::timestamptz, due_at), finished_at = now(),
      lease_until = null, lease_token = null
    where ${ofJob(job, token)}`);

export const noteFailure = (
  db: LedgerDb,
  job: LinkJob,
  token: string,
  error: string
) =>
  db.execute(sql`
    update ledger.link_jobs set error = ${error}, finished_at = now()
    where ${ofJob(job, token)}`);
