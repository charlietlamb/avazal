import { Transient } from "@avazal/google-sync/errors";
import { JobQueue } from "@avazal/jobs";
import { Clock, Context, Effect, Layer } from "effect";
import {
  type CalendarJob,
  deduplicationId,
  encodeCalendarJob,
  groupOf,
} from "../domain/jobs";

export interface CalendarJobsShape {
  readonly enqueue: (job: CalendarJob) => Effect.Effect<void, Transient>;
}

export class CalendarJobs extends Context.Tag("@avazal/calendar/CalendarJobs")<
  CalendarJobs,
  CalendarJobsShape
>() {}

export const CalendarJobsLive = Layer.effect(
  CalendarJobs,
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    return CalendarJobs.of({
      enqueue: (job) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          yield* queue.send({
            groupId: groupOf(job),
            deduplicationId: deduplicationId(job, now),
            body: encodeCalendarJob(job),
          });
        }).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason })),
          Effect.withSpan("CalendarJobs.enqueue"),
          Effect.annotateLogs({ group: groupOf(job), job: job._tag })
        ),
    });
  })
);
