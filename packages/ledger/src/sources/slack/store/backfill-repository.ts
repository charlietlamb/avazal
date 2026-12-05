import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, selectOne, storeCall } from "../../../store/store-call";

const BACKFILL_MAPPING_VERSION = "slack-1";

export const BackfillRow = Schema.Struct({
  org_id: Schema.String,
  batch_id: Schema.String,
  source_id: Schema.String,
  channel_id: Schema.String,
  generation: Schema.Number,
  depth_days: Schema.Number,
  state: Schema.String,
  history_cursor: Schema.NullOr(Schema.String),
  history_done: Schema.Boolean,
  threads: Schema.Array(Schema.String),
  thread: Schema.NullOr(Schema.String),
  reply_cursor: Schema.NullOr(Schema.String),
  pages: Schema.Number,
});
export type BackfillRow = typeof BackfillRow.Type;

export const createBackfill = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string,
  batchId: string,
  generation: number,
  depthDays: number,
  at: Date
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await tx.execute(sql`
        insert into ledger.batches (org_id, id, source_id, kind, mapping_version, generation, created_at)
        values (${orgId}, ${batchId}, ${sourceId}, 'backfill', ${BACKFILL_MAPPING_VERSION}, ${generation}, ${at})`);
      await tx.execute(sql`
        insert into ledger.slack_backfills (org_id, batch_id, source_id, channel_id, generation, depth_days, threads, started_at)
        values (${orgId}, ${batchId}, ${sourceId}, ${channelId}, ${generation}, ${depthDays}, '{}'::text[], ${at})`);
      await tx.execute(
        sql`update ledger.source_targets set backfill_batch_id = ${batchId} where org_id = ${orgId} and source_id = ${sourceId} and target = ${channelId}`
      );
    })
  );

export const readBackfill = (db: LedgerDb, orgId: string, batchId: string) =>
  selectOne(
    db,
    BackfillRow,
    sql`select org_id, batch_id, source_id, channel_id, generation, depth_days, state, history_cursor, history_done, threads, thread, reply_cursor, pages
      from ledger.slack_backfills where org_id = ${orgId} and batch_id = ${batchId}`
  );

export const runningBackfills = (db: LedgerDb, limit: number) =>
  select(
    db,
    BackfillRow,
    sql`select b.org_id, b.batch_id, b.source_id, b.channel_id, b.generation, b.depth_days, b.state, b.history_cursor, b.history_done, b.threads, b.thread, b.reply_cursor, b.pages
      from ledger.slack_backfills b
      join ledger.sources s on s.org_id = b.org_id and s.id = b.source_id
      join ledger.source_targets t on t.org_id = b.org_id and t.source_id = b.source_id and t.target = b.channel_id
      where b.state = 'running' and s.enabled and t.state = 'recording' and t.generation = b.generation
      order by b.started_at limit ${limit}`
  );

export interface Progress {
  readonly done: boolean;
  readonly historyCursor: string | undefined;
  readonly historyDone: boolean;
  readonly replyCursor: string | undefined;
  readonly thread: string | undefined;
  readonly threads: readonly string[];
}

export const saveProgress = (
  db: LedgerDb,
  orgId: string,
  batchId: string,
  expectedPages: number,
  progress: Progress,
  at: Date
) =>
  storeCall(() =>
    db.execute(sql`
      update ledger.slack_backfills set
        history_cursor = ${progress.historyCursor ?? null}, history_done = ${progress.historyDone},
        threads = ${textArray(progress.threads)}, thread = ${progress.thread ?? null},
        reply_cursor = ${progress.replyCursor ?? null}, pages = pages + 1,
        state = ${progress.done ? "done" : "running"},
        completed_at = ${progress.done ? at : null}
      where org_id = ${orgId} and batch_id = ${batchId} and state = 'running'
        and pages = ${expectedPages}`)
  );

const Erased = Schema.Struct({ key: Schema.String });

export const erasedMessages = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  keys: readonly string[]
) =>
  select(
    db,
    Erased,
    sql`select key from ledger.erasures where org_id = ${orgId} and source_id = ${sourceId} and scope = 'message' and key = any(${textArray(keys)})`
  );
