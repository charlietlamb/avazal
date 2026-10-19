import { MailJobs } from "@avazal/mail/mail-jobs";
import { Config, Effect, Layer, Schedule } from "effect";

export const LocalSchedulesLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const enabled = yield* Config.boolean("MAIL_LOCAL_SCHEDULES").pipe(
      Config.withDefault(false)
    );
    if (!enabled) {
      return;
    }
    const jobs = yield* MailJobs;
    const every = (
      interval: Schedule.Schedule<unknown>,
      job: Parameters<typeof jobs.enqueue>[0]
    ) =>
      Effect.forkScoped(
        jobs.enqueue(job).pipe(Effect.ignoreLogged, Effect.repeat(interval))
      );
    yield* every(Schedule.spaced("5 minutes"), { _tag: "SweepStale" });
    yield* every(Schedule.spaced("1 day"), { _tag: "RenewWatches" });
    yield* every(Schedule.spaced("1 day"), { _tag: "CheckSendingDomains" });
    yield* every(Schedule.spaced("1 day"), { _tag: "PullPostmaster" });
    yield* Effect.logInfo("local mail schedules running");
  })
);
