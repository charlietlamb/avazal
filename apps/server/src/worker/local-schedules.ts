import {
  ACCESS_SCHEDULE_GROUP,
  encodeAccessJob,
} from "@avazal/access/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { CalendarJobs } from "@avazal/calendar/services/calendar-jobs";
import { ChatJobs } from "@avazal/chat-sync/services/chat-jobs";
import { JobQueue, type JobQueueError } from "@avazal/jobs";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import type { Transient } from "@avazal/schema/providers/errors";
import { Clock, Config, Duration, Effect, Layer, Schedule } from "effect";
import { KeyLifecycle } from "../keys/key-lifecycle";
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
    const ambient = yield* AmbientQueue;
    const queue = yield* JobQueue;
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
      Schedule.spaced(INTERVALS.triggerTick),
      ambient.enqueue([{ _tag: "TriggerTick" }])
    );
    yield* every(
      Schedule.spaced(INTERVALS.keySweep),
      keys.enqueue({ _tag: "SweepKeys" })
    );
    yield* every(
      Schedule.spaced(INTERVALS.accessPrune),
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        queue.send({
          groupId: ACCESS_SCHEDULE_GROUP,
          deduplicationId: `prune-access-events:${Math.floor(now / Duration.toMillis(INTERVALS.accessPrune))}`,
          body: encodeAccessJob({ _tag: "PruneAccessEvents" }),
        })
      )
    );
    yield* Effect.logInfo("local mail schedules running");
  })
);
