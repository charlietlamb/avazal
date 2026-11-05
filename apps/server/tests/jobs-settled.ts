import { TestAiQueueResources } from "@avazal/ai/test-ai-queue";
import { TestOutboxQueueResources } from "@avazal/mail/test-outbox-queue";
import { eventually } from "@avazal/testing/eventually";
import { queueDrained, TestQueue } from "@avazal/testing/test-queue";
import { Effect } from "effect";

const allDrained = Effect.gen(function* () {
  const ai = yield* TestAiQueueResources;
  const queues = [
    yield* TestQueue,
    yield* TestOutboxQueueResources,
    ai.realtime,
    ai.backfill,
  ];
  const drained = yield* Effect.all(queues.map(queueDrained), {
    concurrency: "unbounded",
  });
  return drained.every(Boolean);
});

/* Every worker queue is empty with nothing in flight, so no job is left to
   change what the test reads next. */
export const jobsSettled = eventually(allDrained, Boolean, 30_000);
