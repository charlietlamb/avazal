import { createHash } from "node:crypto";
import {
  type JobQueueConfigShape,
  type JobQueueShape,
  makeJobQueue,
  SqsClient,
} from "@avazal/jobs";
import { Transient } from "@avazal/mail/errors";
import { Config, Context, Effect, Layer } from "effect";
import { type AiJob, encodeAiJob } from "../domain/jobs";

export class AiQueue extends Context.Tag("@avazal/ai/AiQueue")<
  AiQueue,
  JobQueueShape
>() {}

export const AiQueueConfig = Config.all({
  queueUrl: Config.string("AI_QUEUE_URL"),
  waitTimeSeconds: Config.integer("AI_QUEUE_WAIT_SECONDS").pipe(
    Config.withDefault(20)
  ),
  visibilityTimeoutSeconds: Config.integer("AI_QUEUE_VISIBILITY_SECONDS").pipe(
    Config.withDefault(60)
  ),
  batchSize: Config.succeed(10),
  concurrency: Config.integer("AI_WORKER_CONCURRENCY").pipe(
    Config.withDefault(10)
  ),
});

export const AiQueueWith = (config: JobQueueConfigShape) =>
  Layer.effect(
    AiQueue,
    Effect.flatMap(SqsClient, (client) => makeJobQueue(client, config))
  );

export const AiQueueLive = Layer.unwrapEffect(
  Effect.map(AiQueueConfig, AiQueueWith)
);

const ENQUEUE_CONCURRENCY = 10;

export const enqueueAiJobs = (jobs: readonly AiJob[]) =>
  Effect.gen(function* () {
    const queue = yield* AiQueue;
    yield* Effect.forEach(
      jobs,
      (job) => {
        const body = encodeAiJob(job);
        return queue.send({
          groupId: job.accountId,
          deduplicationId: createHash("sha256").update(body).digest("hex"),
          body,
        });
      },
      { concurrency: ENQUEUE_CONCURRENCY, discard: true }
    );
  }).pipe(
    Effect.mapError((error) => new Transient({ reason: error.reason })),
    Effect.withSpan("AiQueue.enqueue"),
    Effect.annotateLogs({ jobs: jobs.length })
  );
