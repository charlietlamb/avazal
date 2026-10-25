import { CalendarJobs } from "@avazal/calendar/calendar-jobs";
import { ChatJobs } from "@avazal/chat-sync/chat-jobs";
import type { Transient } from "@avazal/google-sync/errors";
import { MailJobs } from "@avazal/mail/mail-jobs";
import { Config, Duration, Effect, Layer, Schedule } from "effect";

export const LocalSchedulesLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const enabled = yield* Config.boolean("MAIL_LOCAL_SCHEDULES").pipe(
      Config.withDefault(false)
    );
    if (!enabled) {
      return;
    }
    const sweepSeconds = yield* Config.integer("MAIL_LOCAL_SWEEP_SECONDS").pipe(
      Config.withDefault(30)
    );
    const mail = yield* MailJobs;
    const calendar = yield* CalendarJobs;
    const chat = yield* ChatJobs;
    const every = (
      interval: Schedule.Schedule<unknown>,
      enqueue: Effect.Effect<void, Transient>
    ) =>
      Effect.forkScoped(
        enqueue.pipe(Effect.ignoreLogged, Effect.repeat(interval))
      );
    yield* every(
      Schedule.spaced(Duration.seconds(sweepSeconds)),
      mail.enqueue({ _tag: "SweepStale" })
    );
    yield* every(
      Schedule.spaced("1 day"),
      mail.enqueue({ _tag: "RenewWatches" })
    );
    yield* every(
      Schedule.spaced("1 day"),
      mail.enqueue({ _tag: "CheckSendingDomains" })
    );
    yield* every(
      Schedule.spaced("1 day"),
      mail.enqueue({ _tag: "PullPostmaster" })
    );
    yield* every(
      Schedule.spaced("1 day"),
      calendar.enqueue({ _tag: "ExtendCalendarWindow" })
    );
    yield* every(
      Schedule.spaced("5 minutes"),
      calendar.enqueue({ _tag: "ReleaseExpiredHolds" })
    );
    yield* every(
      Schedule.spaced("5 minutes"),
      chat.enqueue({ _tag: "ChatSweep" })
    );
    yield* Effect.logInfo("local mail schedules running");
  })
);
