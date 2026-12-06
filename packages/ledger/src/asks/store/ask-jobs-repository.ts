import { sql } from "drizzle-orm";
import { askJobs } from "../../db/tables/ask-jobs";
import type { LedgerTx } from "../../store/ledger-db";

const ASK_JOBS_CHANNEL = "ledger_ask_jobs";

export const enqueueJobs = async (
  tx: LedgerTx,
  orgId: string,
  eventIds: readonly string[],
  dueAt: Date
) => {
  if (eventIds.length === 0) {
    return;
  }
  await tx
    .insert(askJobs)
    .values(eventIds.map((eventId) => ({ orgId, eventId, dueAt })))
    .onConflictDoNothing();
  await tx.execute(sql`select pg_notify(${ASK_JOBS_CHANNEL}, ${orgId})`);
};
