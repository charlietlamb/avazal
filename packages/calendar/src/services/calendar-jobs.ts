import { JobQueue } from "@avazal/jobs";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { Transient } from "@avazal/schema/providers/errors";
import { Context, Effect, Layer } from "effect";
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
    const enqueue = makeEnqueuer(yield* JobQueue, {
      span: "CalendarJobs.enqueue",
      encode: encodeCalendarJob,
      groupOf,
      deduplicationId,
      annotations: (job: CalendarJob) => ({
        group: groupOf(job),
        job: job._tag,
      }),
    });
    return CalendarJobs.of({
      enqueue: (job) =>
        enqueue(job).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason }))
        ),
    });
  })
);
