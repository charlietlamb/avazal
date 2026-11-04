import { Transient } from "@avazal/google-sync/errors";
import { JobQueue } from "@avazal/jobs";
import { Clock, Context, Effect, Layer } from "effect";
import {
  deduplicationId,
  encodeMailJob,
  groupOf,
  type MailJob,
} from "../domain/jobs";

export interface MailJobsShape {
  readonly enqueue: (job: MailJob) => Effect.Effect<void, Transient>;
}

export class MailJobs extends Context.Tag("@avazal/mail/MailJobs")<
  MailJobs,
  MailJobsShape
>() {}

export const enqueueBestEffort = (
  jobs: MailJobsShape,
  job: MailJob,
  message: string
) =>
  jobs
    .enqueue(job)
    .pipe(
      Effect.catchAll((error) =>
        Effect.logWarning(message).pipe(
          Effect.annotateLogs({ reason: error.reason })
        )
      )
    );

export const MailJobsLive = Layer.effect(
  MailJobs,
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    return MailJobs.of({
      enqueue: (job) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          yield* queue.send({
            groupId: groupOf(job),
            deduplicationId: deduplicationId(job, now),
            body: encodeMailJob(job),
          });
        }).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason })),
          Effect.withSpan("MailJobs.enqueue"),
          Effect.annotateLogs({ group: groupOf(job), job: job._tag })
        ),
    });
  })
);
