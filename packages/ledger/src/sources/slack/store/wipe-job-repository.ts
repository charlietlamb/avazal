import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, storeCall } from "../../../store/store-call";

export const WipeJob = Schema.Struct({
  org_id: OrganizationId,
  scope: Schema.Literal("message", "channel", "source"),
  key: Schema.String,
  generation: Schema.Number,
  source_id: SourceId,
});
export type WipeJob = typeof WipeJob.Type;

export interface WipeLease {
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

export const claimWipeJobs = (db: LedgerDb, limit: number, lease: WipeLease) =>
  select(
    db,
    WipeJob,
    sql`with due as (
        select org_id, source_id, scope, key, generation from ledger.wipe_jobs
        where (state = 'pending' or (state = 'leased' and lease_until < ${lease.now}))
        order by created_at limit ${limit}
        for update skip locked
      )
      update ledger.wipe_jobs j
      set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = j.attempts + 1
      from due
      where (j.org_id, j.source_id, j.scope, j.key, j.generation) =
        (due.org_id, due.source_id, due.scope, due.key, due.generation)
      returning j.org_id, j.source_id, j.scope, j.key, j.generation`
  );

export const finishWipe = (
  db: LedgerDb,
  job: WipeJob,
  token: string,
  at: Date
) =>
  storeCall(() =>
    db.execute(sql`
      update ledger.wipe_jobs set state = 'done', done_at = ${at}, lease_until = null, lease_token = null
      where org_id = ${job.org_id} and source_id = ${job.source_id} and scope = ${job.scope} and key = ${job.key}
        and generation = ${job.generation} and lease_token = ${token}`)
  );
