import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { reclaimable } from "../../db/lease-sql";
import { askJobs } from "../../db/tables/ask-jobs";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { sweepTables } from "../../sweeper/sweep-job";
import { txRows } from "../../work/store/tx-rows";
import type { JobSpec, StoredJob } from "../ask-needs";

export const ASK_JOBS_CHANNEL = sweepTables.ask_jobs.channel;

const Questions = Schema.NullOr(Schema.Array(Schema.String));

export const AskJob = Schema.Struct({
  orgId: Schema.String,
  eventId: Schema.String,
  questions: Questions,
  subjectAskId: Schema.NullOr(Schema.String),
  subjectEventId: Schema.NullOr(Schema.String),
});
export type AskJob = typeof AskJob.Type;

const JobRow = Schema.Struct({
  eventId: Schema.String,
  questions: Questions,
  subjectAskId: Schema.NullOr(Schema.String),
  state: Schema.String,
});

export interface AskLease {
  readonly maxAttempts: number;
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

export const enqueueJobs = async (
  tx: LedgerTx,
  orgId: string,
  specs: readonly JobSpec[],
  dueAt: Date
) => {
  if (specs.length === 0) {
    return;
  }
  await tx
    .insert(askJobs)
    .values(
      specs.map((spec) => ({
        orgId,
        ...spec,
        questions: [...spec.questions],
        dueAt,
      }))
    )
    .onConflictDoUpdate({
      target: [askJobs.orgId, askJobs.eventId],
      set: {
        questions: sql`excluded.questions`,
        subjectAskId: sql`excluded.subject_ask_id`,
        subjectEventId: sql`excluded.subject_event_id`,
        dueAt: sql`excluded.due_at`,
        state: "pending",
        reason: null,
        attempts: 0,
      },
      setWhere: sql`${askJobs.state} <> 'leased'`,
    });
  await tx.execute(sql`select pg_notify(${ASK_JOBS_CHANNEL}, ${orgId})`);
};

export const storedJobs = async (
  tx: LedgerTx,
  orgId: string,
  eventIds: readonly string[]
): Promise<ReadonlyMap<string, StoredJob>> =>
  new Map(
    (
      await txRows(
        tx,
        JobRow,
        sql`select event_id as "eventId", questions, subject_ask_id as "subjectAskId", state
          from ledger.ask_jobs where org_id = ${orgId} and event_id = any(${textArray(eventIds)})`
      )
    ).map(({ eventId, ...job }) => [eventId, job])
  );

export const claimAskJobs = async (
  db: LedgerDb,
  limit: number,
  lease: AskLease
) => {
  const { rows } = await db.execute(sql`
    update ledger.ask_jobs j
    set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = j.attempts + 1
    where (j.org_id, j.event_id) in (
      select org_id, event_id from ledger.ask_jobs
      where ${reclaimable(lease.now, lease.maxAttempts)} and due_at <= ${lease.now}
      order by due_at limit ${limit}
      for update skip locked
    )
    returning j.org_id as "orgId", j.event_id as "eventId", j.questions,
      j.subject_ask_id as "subjectAskId", j.subject_event_id as "subjectEventId"`);
  return rowsOf(AskJob)(rows);
};

const ofJob = (job: AskJob, token: string) =>
  sql`org_id = ${job.orgId} and event_id = ${job.eventId} and lease_token = ${token}`;

export const lockAskJob = async (tx: LedgerTx, job: AskJob, token: string) => {
  const { rows } = await tx.execute(
    sql`select 1 from ledger.ask_jobs where ${ofJob(job, token)} for update`
  );
  return rows.length > 0;
};

export const settleAskJob = (
  db: LedgerDb | LedgerTx,
  job: AskJob,
  token: string,
  skipped: "safeguard" | null
) =>
  db.execute(sql`
    update ledger.ask_jobs
    set state = ${skipped === null ? "done" : "skipped"}, reason = ${skipped}, lease_until = null, lease_token = null
    where ${ofJob(job, token)}`);
