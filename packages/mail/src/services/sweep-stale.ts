import { Clock, Duration, Effect } from "effect";
import { MailStore } from "../repositories/mail-store";
import { MailJobs } from "./mail-jobs";

const BACKFILL_STALL = Duration.minutes(15);

export const sweepStale = Effect.gen(function* () {
  const store = yield* MailStore;
  const jobs = yield* MailJobs;
  const now = yield* Clock.currentTimeMillis;
  const syncable = yield* store.syncableAccounts();
  const stalled = yield* store.stalledBackfills(
    new Date(now - Duration.toMillis(BACKFILL_STALL))
  );
  yield* Effect.forEach(syncable, (accountId) =>
    jobs.enqueue({ _tag: "Sync", accountId })
  );
  yield* Effect.forEach(stalled, (accountId) =>
    jobs.enqueue({ _tag: "BackfillPage", accountId, phase: "headers" })
  );
  yield* Effect.logInfo("sweep enqueued").pipe(
    Effect.annotateLogs({ syncs: syncable.length, backfills: stalled.length })
  );
  return syncable.length + stalled.length;
});
