import { createHash } from "node:crypto";
import { Transient } from "@avazal/google-sync/errors";
import {
  type JobQueueConfigShape,
  type JobQueueShape,
  makeJobQueue,
  SqsClient,
} from "@avazal/jobs";
import { Array as Arr, Config, Context, Effect, Layer } from "effect";
import { type AiJob, type AiLane, encodeAiJob, laneOf } from "../domain/jobs";

export type AiQueueShape = Readonly<Record<AiLane, JobQueueShape>>;

export class AiQueue extends Context.Tag("@avazal/ai/AiQueue")<
  AiQueue,
  AiQueueShape
>() {}

const realtimeUrl = Config.string("AI_QUEUE_URL");

export const AiQueueConfig = Config.all({
  realtime: Config.all({
    queueUrl: realtimeUrl,
    waitTimeSeconds: Config.integer("AI_QUEUE_WAIT_SECONDS").pipe(
      Config.withDefault(20)
    ),
    visibilityTimeoutSeconds: Config.integer(
      "AI_QUEUE_VISIBILITY_SECONDS"
    ).pipe(Config.withDefault(60)),
    batchSize: Config.succeed(10),
    concurrency: Config.integer("AI_WORKER_CONCURRENCY").pipe(
      Config.withDefault(10)
    ),
  }),
  backfill: Config.all({
    queueUrl: Config.string("AI_BACKFILL_QUEUE_URL").pipe(
      Config.orElse(() => Config.map(realtimeUrl, (url) => `${url}-backfill`))
    ),
    waitTimeSeconds: Config.integer("AI_QUEUE_WAIT_SECONDS").pipe(
      Config.withDefault(20)
    ),
    visibilityTimeoutSeconds: Config.integer(
      "AI_QUEUE_VISIBILITY_SECONDS"
    ).pipe(Config.withDefault(60)),
    batchSize: Config.succeed(10),
    concurrency: Config.integer("AI_BACKFILL_WORKER_CONCURRENCY").pipe(
      Config.withDefault(1)
    ),
  }),
});

export const AiQueueWith = (
  config: Readonly<Record<AiLane, JobQueueConfigShape>>
) =>
  Layer.effect(
    AiQueue,
    Effect.gen(function* () {
      const client = yield* SqsClient;
      return {
        realtime: yield* makeJobQueue(client, config.realtime),
        backfill: yield* makeJobQueue(client, config.backfill),
      };
    })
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
        return queue[laneOf(job)].send({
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
    Effect.annotateLogs({
      jobs: jobs.length,
      lanes: Arr.dedupe(jobs.map(laneOf)).join(","),
    })
  );
