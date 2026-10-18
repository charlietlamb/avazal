import { Clock, Duration, Effect } from "effect";
import { MailStore } from "../repositories/mail-store";
import { MailJobs } from "./mail-jobs";

const RENEW_AHEAD = Duration.days(1);

export const renewWatches = Effect.gen(function* () {
  const store = yield* MailStore;
  const jobs = yield* MailJobs;
  const now = yield* Clock.currentTimeMillis;
  const due = yield* store.watchesDueBefore(
    new Date(now + Duration.toMillis(RENEW_AHEAD))
  );
  yield* Effect.forEach(due, (accountId) =>
    jobs.enqueue({ _tag: "RenewWatch", accountId })
  );
  yield* Effect.logInfo("watch renewals enqueued").pipe(
    Effect.annotateLogs({ count: due.length })
  );
  return due.length;
});
