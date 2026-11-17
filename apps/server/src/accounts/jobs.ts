import { AccountDeletion } from "@avazal/auth/deletion/account-deletion";
import { JobQueue, Outcome } from "@avazal/jobs";
import { Context, Duration, Effect, Layer, Schema } from "effect";

export const AccountJob = Schema.Union(
  Schema.TaggedStruct("SweepAccountDeletions", {}),
  Schema.TaggedStruct("DeleteAccount", { userId: Schema.String })
);
export type AccountJob = typeof AccountJob.Type;
export const accountGroupOf = (job: AccountJob) =>
  "userId" in job ? `accounts:${job.userId}` : "accounts:schedules";
const encode = Schema.encodeSync(Schema.parseJson(AccountJob));
const make = Effect.gen(function* () {
  const queue = yield* JobQueue;
  const accounts = yield* AccountDeletion;
  const enqueue = (job: AccountJob) =>
    queue.send({
      body: encode(job),
      groupId: accountGroupOf(job),
      deduplicationId:
        "userId" in job ? `delete-account:${job.userId}` : job._tag,
    });
  const handle = (job: AccountJob) =>
    Effect.gen(function* () {
      if (job._tag === "DeleteAccount") {
        return (yield* accounts.run(job.userId))
          ? Outcome.Done()
          : Outcome.Defer(Duration.hours(1));
      }
      const due = yield* accounts.sweep;
      yield* Effect.forEach(due, (userId) =>
        enqueue({ _tag: "DeleteAccount", userId })
      );
      yield* Effect.logInfo("account deletion sweep completed").pipe(
        Effect.annotateLogs({ accounts: due.length })
      );
      return Outcome.Done();
    }).pipe(Effect.withSpan("AccountJobs.handle"));
  return { enqueue, handle };
});
export class AccountJobs extends Context.Tag("@avazal/server/AccountJobs")<
  AccountJobs,
  Effect.Effect.Success<typeof make>
>() {}
export const AccountJobsLive = Layer.effect(AccountJobs, make);
