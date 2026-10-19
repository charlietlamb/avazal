import { SqsClient } from "@avazal/jobs";
import { makeTestQueue, type TestQueueShape } from "@avazal/testing/test-queue";
import { Context, Effect, Layer } from "effect";
import type { AiLane } from "../domain/jobs";
import { AiQueueWith } from "./ai-queue";

export class TestAiQueueResources extends Context.Tag(
  "@avazal/ai/TestAiQueueResources"
)<TestAiQueueResources, Readonly<Record<AiLane, TestQueueShape>>>() {}

const Resources = Layer.scoped(
  TestAiQueueResources,
  Effect.all({
    realtime: makeTestQueue("standard"),
    backfill: makeTestQueue("standard"),
  })
);

const laneConfig = (queue: TestQueueShape) => ({
  queueUrl: queue.queueUrl,
  waitTimeSeconds: 1,
  visibilityTimeoutSeconds: 2,
  batchSize: 10,
  concurrency: 4,
});

export const TestAiQueue = Layer.unwrapEffect(
  Effect.map(TestAiQueueResources, (queues) =>
    AiQueueWith({
      realtime: laneConfig(queues.realtime),
      backfill: { ...laneConfig(queues.backfill), concurrency: 1 },
    }).pipe(Layer.provide(Layer.succeed(SqsClient, queues.realtime.client)))
  )
).pipe(Layer.provideMerge(Resources));
