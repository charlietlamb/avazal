import { SqsClient } from "@avazal/jobs";
import { makeTestQueue, type TestQueueShape } from "@avazal/testing/test-queue";
import { Context, Effect, Layer } from "effect";
import { AiQueueWith } from "./ai-queue";

export class TestAiQueueResources extends Context.Tag(
  "@avazal/ai/TestAiQueueResources"
)<TestAiQueueResources, TestQueueShape>() {}

const Resources = Layer.scoped(TestAiQueueResources, makeTestQueue("standard"));

export const TestAiQueue = Layer.unwrapEffect(
  Effect.map(TestAiQueueResources, (queue) =>
    AiQueueWith({
      queueUrl: queue.queueUrl,
      waitTimeSeconds: 1,
      visibilityTimeoutSeconds: 2,
      batchSize: 10,
      concurrency: 4,
    }).pipe(Layer.provide(Layer.succeed(SqsClient, queue.client)))
  )
).pipe(Layer.provideMerge(Resources));
