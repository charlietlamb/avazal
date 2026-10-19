import { Clock, Duration, Effect } from "effect";
import { ReadyMessages } from "../ports/ready-messages";
import { MailStore } from "../repositories/mail-store";
import { MailJobs } from "./mail-jobs";

const BACKFILL_STALL = Duration.minutes(15);
const PUSH_STALL = Duration.minutes(1);
const PUSHED_RETENTION = Duration.hours(1);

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
  const unpushed = yield* store.accountsWithUnpushed(
    new Date(now - Duration.toMillis(PUSH_STALL))
  );
  yield* Effect.forEach(unpushed, (accountId) =>
    jobs.enqueue({ _tag: "PushChanges", accountId })
  );
  yield* store.prunePushed(new Date(now - Duration.toMillis(PUSHED_RETENTION)));
  const unclassified = yield* (yield* ReadyMessages).sweep();
  yield* Effect.logInfo("sweep enqueued").pipe(
    Effect.annotateLogs({
      syncs: syncable.length,
      backfills: stalled.length,
      pushes: unpushed.length,
      ready: unclassified,
    })
  );
  return syncable.length + stalled.length + unpushed.length;
});
