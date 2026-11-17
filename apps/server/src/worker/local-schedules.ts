import { CalendarJobs } from "@avazal/calendar/services/calendar-jobs";
import { ChatJobs } from "@avazal/chat-sync/services/chat-jobs";
import type { JobQueueError } from "@avazal/jobs";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import type { Transient } from "@avazal/schema/providers/errors";
import { Config, Duration, Effect, Layer, Schedule } from "effect";
import { KeyLifecycle } from "@/keys/key-lifecycle";
import { AccountJobs } from "../accounts/jobs";
import { INTERVALS } from "./intervals";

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
    const keys = yield* KeyLifecycle;
    const accounts = yield* AccountJobs;
    const every = (
      interval: Schedule.Schedule<unknown>,
      enqueue: Effect.Effect<void, Transient | JobQueueError>
    ) =>
      Effect.forkScoped(
        enqueue.pipe(Effect.ignoreLogged, Effect.repeat(interval))
      );
    yield* every(
      Schedule.spaced(Duration.seconds(sweepSeconds)),
      mail.enqueue({ _tag: "SweepStale" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.watchRenewal),
      mail.enqueue({ _tag: "RenewWatches" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.calendarWindow),
      calendar.enqueue({ _tag: "ExtendCalendarWindow" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.chatSweep),
      chat.enqueue({ _tag: "ChatSweep" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.keySweep),
      keys.enqueue({ _tag: "SweepKeys" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.purge),
      keys.enqueue({ _tag: "PurgeDestroyedScopes" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.accountDeletion),
      accounts.enqueue({ _tag: "SweepAccountDeletions" })
    );
    yield* Effect.logInfo("local mail schedules running");
  })
);
