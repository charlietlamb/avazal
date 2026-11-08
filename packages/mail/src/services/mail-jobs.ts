import { JobQueue } from "@avazal/jobs";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { Transient } from "@avazal/schema/providers/errors";
import { Context, Effect, Layer } from "effect";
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
    const enqueue = makeEnqueuer(yield* JobQueue, {
      span: "MailJobs.enqueue",
      encode: encodeMailJob,
      groupOf,
      deduplicationId,
      annotations: (job: MailJob) => ({ group: groupOf(job), job: job._tag }),
    });
    return MailJobs.of({
      enqueue: (job) =>
        enqueue(job).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason }))
        ),
    });
  })
);
