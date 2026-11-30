import { expect, test } from "bun:test";
import { ChangeMessageVisibilityCommand } from "@aws-sdk/client-sqs";
import {
  Deferred,
  type Duration,
  Effect,
  Fiber,
  Logger,
  LogLevel,
  Queue,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { makeJobQueue, Outcome } from "../src/job-queue";
import type { JobQueueConfigShape } from "../src/job-queue-config";
import { fakeSqs, inputOf, message } from "./fake-sqs";

const CONFIG: JobQueueConfigShape = {
  batchSize: 1,
  concurrency: 1,
  queueUrl: "http://127.0.0.1:4566/000000000000/test.fifo",
  visibilityTimeoutSeconds: 60,
  waitTimeSeconds: 0,
};

const CHANGE_VISIBILITY = ChangeMessageVisibilityCommand.name;

const retryAfter = (
  receiveCount: number,
  handle: Effect.Effect<Outcome, unknown>,
  config: Partial<JobQueueConfigShape> = {}
) =>
  Effect.gen(function* () {
    const settled = yield* Deferred.make<void>();
    const { client, sent } = fakeSqs(message(receiveCount), (name) => {
      if (name === CHANGE_VISIBILITY) {
        Deferred.unsafeDone(settled, Effect.void);
      }
    });
    const queue = yield* makeJobQueue(client, { ...CONFIG, ...config });
    const consumer = yield* Effect.fork(queue.consume(() => handle));
    yield* Deferred.await(settled);
    yield* Fiber.interrupt(consumer);
    return inputOf(sent, CHANGE_VISIBILITY)?.VisibilityTimeout;
  }).pipe(
    Logger.withMinimumLogLevel(LogLevel.None),
    Effect.provide(TestContext.TestContext),
    Effect.runPromise
  );

const transient = Effect.fail("provider unavailable");

test.each([
  [1, 15],
  [2, 60],
  [3, 240],
  [4, 900],
])("a failure on receive %i retries after %i seconds", async (receiveCount, seconds) => {
  expect(await retryAfter(receiveCount, transient)).toBe(seconds);
});

test("the last allowed receive releases the message at once so it dead-letters", async () => {
  expect(await retryAfter(5, transient)).toBe(0);
});

test("receives past the schedule keep the longest delay", async () => {
  expect(await retryAfter(7, transient, { maxReceives: 10 })).toBe(900);
});

test("a defect backs off like any other failure", async () => {
  expect(await retryAfter(1, Effect.die(new Error("bug")))).toBe(15);
});

const unknownTag = Effect.as(
  Schema.decodeUnknown(Schema.parseJson(Schema.TaggedStruct("Known", {})))(
    JSON.stringify({ _tag: "AddedByANewerDeploy" })
  ),
  Outcome.Done()
);

test.each([
  [1, 15],
  [2, 60],
  [5, 0],
])("a body that does not decode on receive %i is released after %i seconds", async (receiveCount, seconds) => {
  expect(await retryAfter(receiveCount, unknownTag)).toBe(seconds);
});

test("the heartbeat renews the full visibility every third of it", async () => {
  const renewals = await Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const beats = yield* Queue.unbounded<void>();
    const { client, sent } = fakeSqs(message(1), (name) => {
      if (name === CHANGE_VISIBILITY) {
        Queue.unsafeOffer(beats, undefined);
      }
    });
    const queue = yield* makeJobQueue(client, CONFIG);
    const consumer = yield* Effect.fork(
      queue.consume(() =>
        Effect.zipRight(Deferred.succeed(started, undefined), Effect.never)
      )
    );
    const beatAfter = (duration: Duration.DurationInput) =>
      Effect.zipRight(TestClock.adjust(duration), Queue.take(beats));
    yield* Deferred.await(started);
    yield* TestClock.adjust("19 seconds");
    yield* Effect.promise(() => Bun.sleep(10));
    expect(yield* Queue.size(beats)).toBe(0);
    yield* beatAfter("1 second");
    yield* beatAfter("20 seconds");
    yield* beatAfter("20 seconds");
    const renewed = sent
      .filter((entry) => entry.name === CHANGE_VISIBILITY)
      .map((entry) => entry.input.VisibilityTimeout);
    yield* Fiber.interrupt(consumer);
    return renewed;
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

  expect(renewals).toEqual([60, 60, 60]);
});
