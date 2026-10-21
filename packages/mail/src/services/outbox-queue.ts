import { Transient } from "@avazal/google-sync/errors";
import {
  type JobQueueConfigShape,
  makeJobQueue,
  Outcome,
  SqsClient,
} from "@avazal/jobs";
import type { OutboxId } from "@avazal/schema/outbox";
import { Config, Context, Duration, Effect, Layer, Schema } from "effect";
import { OutboxJob } from "../domain/outbox";

export interface OutboxQueueShape {
  readonly consume: <R>(
    deliver: (outboxId: OutboxId) => Effect.Effect<void, never, R>
  ) => Effect.Effect<void, never, R>;
  readonly deliverAfter: (
    outboxId: OutboxId,
    delay: Duration.Duration
  ) => Effect.Effect<void, Transient>;
}

export class OutboxQueue extends Context.Tag("@avazal/mail/OutboxQueue")<
  OutboxQueue,
  OutboxQueueShape
>() {}

const OutboxQueueConfig = Config.all({
  queueUrl: Config.string("OUTBOX_QUEUE_URL"),
  waitTimeSeconds: Config.integer("OUTBOX_QUEUE_WAIT_SECONDS").pipe(
    Config.withDefault(20)
  ),
  visibilityTimeoutSeconds: Config.integer(
    "OUTBOX_QUEUE_VISIBILITY_SECONDS"
  ).pipe(Config.withDefault(60)),
  batchSize: Config.succeed(10),
  concurrency: Config.integer("OUTBOX_WORKER_CONCURRENCY").pipe(
    Config.withDefault(4)
  ),
});

const OutboxJobJson = Schema.parseJson(OutboxJob);
const encodeJob = Schema.encodeSync(OutboxJobJson);
const decodeJob = Schema.decodeUnknown(OutboxJobJson);

const make = (config: JobQueueConfigShape) =>
  Effect.gen(function* () {
    const queue = yield* makeJobQueue(yield* SqsClient, config);

    const deliverAfter = Effect.fn("OutboxQueue.deliverAfter")(
      function* (outboxId: OutboxId, delay: Duration.Duration) {
        yield* queue.send({
          groupId: outboxId,
          deduplicationId: outboxId,
          delaySeconds: Duration.toSeconds(delay),
          body: encodeJob({ _tag: "DeliverOutbox", outboxId }),
        });
      },
      Effect.mapError((error) => new Transient({ reason: error.reason })),
      (effect, outboxId) => Effect.annotateLogs(effect, { outboxId })
    );

    const consume = <R>(
      deliver: (outboxId: OutboxId) => Effect.Effect<void, never, R>
    ) =>
      queue
        .consume((delivery) =>
          Effect.gen(function* () {
            const job = yield* decodeJob(delivery.body);
            yield* deliver(job.outboxId);
            return Outcome.Done();
          })
        )
        .pipe(Effect.withSpan("OutboxQueue.consume"));

    return OutboxQueue.of({ deliverAfter, consume });
  });

export const OutboxQueueWith = (config: JobQueueConfigShape) =>
  Layer.effect(OutboxQueue, make(config));

export const OutboxQueueLive = Layer.unwrapEffect(
  Effect.map(OutboxQueueConfig, OutboxQueueWith)
);
