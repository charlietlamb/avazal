import { sql } from "drizzle-orm";
import { Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { LedgerDb } from "../store/ledger-db";
import { storeCall } from "../store/store-call";
import { type SweepJob, sweepTables } from "./sweep-job";

export const wake = (
  db: LedgerDb,
  jobs: readonly SweepJob[]
): Effect.Effect<void, StoreUnavailable> =>
  Effect.forEach(
    jobs,
    (job) =>
      storeCall(() =>
        db.execute(
          sql`select pg_notify(${sweepTables[job.table].channel}, ${job.orgId})`
        )
      ),
    { discard: true }
  );
