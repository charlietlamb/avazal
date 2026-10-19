import { TestQueue, TestQueueLive } from "@avazal/testing/test-queue";
import { Effect, Layer } from "effect";
import { JobQueueWith } from "./job-queue";

export const TestJobQueue = Layer.unwrapEffect(
  Effect.map(TestQueue, (queue) =>
    JobQueueWith(queue.client, {
      queueUrl: queue.queueUrl,
      waitTimeSeconds: 1,
      visibilityTimeoutSeconds: 2,
      batchSize: 10,
      concurrency: 4,
    })
  )
).pipe(Layer.provideMerge(TestQueueLive));
