import { SqsClient } from "@avazal/jobs";
import { makeTestQueue, type TestQueueShape } from "@avazal/testing/test-queue";
import { Context, Effect, Layer } from "effect";
import { OutboxQueueWith } from "./outbox-queue";

export class TestOutboxQueueResources extends Context.Tag(
  "@avazal/mail/TestOutboxQueueResources"
)<TestOutboxQueueResources, TestQueueShape>() {}

const Resources = Layer.scoped(
  TestOutboxQueueResources,
  makeTestQueue("standard")
);

export const TestOutboxQueue = Layer.unwrapEffect(
  Effect.map(TestOutboxQueueResources, (queue) =>
    OutboxQueueWith({
      queueUrl: queue.queueUrl,
      waitTimeSeconds: 1,
      visibilityTimeoutSeconds: 2,
      batchSize: 10,
      concurrency: 4,
    }).pipe(Layer.provide(Layer.succeed(SqsClient, queue.client)))
  )
).pipe(Layer.provideMerge(Resources));
