import { Clock, Duration, Effect } from "effect";
import { ReadyMessages } from "../../ports/ready-messages";
import { MailStore } from "../../repositories/mail-store";
import { MailJobs } from "../mail-jobs";

const PUSH_STALL = Duration.minutes(1);
const PUSHED_RETENTION = Duration.hours(1);
const EVENTS_KEPT = Duration.days(7);
const RECONCILE_EVERY = Duration.hours(1);
const RECONCILE_SLOT = Duration.minutes(5);

export const sweepUnpushed = Effect.gen(function* () {
  const store = yield* MailStore;
  const jobs = yield* MailJobs;
  const now = yield* Clock.currentTimeMillis;
  const unpushed = yield* store.accountsWithUnpushed(
    new Date(now - Duration.toMillis(PUSH_STALL))
  );
  yield* Effect.forEach(unpushed, (accountId) =>
    jobs.enqueue({ _tag: "PushChanges", accountId })
  );
  yield* store.prunePushed(new Date(now - Duration.toMillis(PUSHED_RETENTION)));
  yield* store.pruneEvents(new Date(now - Duration.toMillis(EVENTS_KEPT)));
  const unclassified = yield* (yield* ReadyMessages).sweep();
  const onlyIfDrifted =
    now % Duration.toMillis(RECONCILE_EVERY) >=
    Duration.toMillis(RECONCILE_SLOT);
  const reconciles = yield* store.syncableAccounts();
  yield* Effect.forEach(reconciles, (accountId) =>
    jobs.enqueue({ _tag: "ReconcileLabels", accountId, onlyIfDrifted })
  );
  yield* Effect.logInfo("sweep enqueued").pipe(
    Effect.annotateLogs({
      pushes: unpushed.length,
      ready: unclassified,
      reconciles: reconciles.length,
      onlyIfDrifted,
    })
  );
  return unpushed.length;
});
