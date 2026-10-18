import { JobQueue } from "@avazal/jobs";
import { Clock, Context, Effect, Layer } from "effect";
import { Transient } from "../domain/errors";
import { deduplicationId, encodeMailJob, type MailJob } from "../domain/jobs";

export interface MailJobsShape {
  readonly enqueue: (job: MailJob) => Effect.Effect<void, Transient>;
}

export class MailJobs extends Context.Tag("@avazal/mail/MailJobs")<
  MailJobs,
  MailJobsShape
>() {}

export const MailJobsLive = Layer.effect(
  MailJobs,
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    return MailJobs.of({
      enqueue: (job) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          yield* queue.send({
            groupId: job.accountId,
            deduplicationId: deduplicationId(job, now),
            body: encodeMailJob(job),
          });
        }).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason })),
          Effect.withSpan("MailJobs.enqueue"),
          Effect.annotateLogs({ accountId: job.accountId, job: job._tag })
        ),
    });
  })
);
