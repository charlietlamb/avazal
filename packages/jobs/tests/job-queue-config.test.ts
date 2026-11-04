import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Either } from "effect";
import { jobQueueConfig } from "../src/job-queue-config";

const read = (env: Record<string, string>) =>
  Effect.runSync(
    Effect.either(
      Effect.withConfigProvider(
        jobQueueConfig({ queue: "MAIL", batchSize: 1, concurrency: 10 }),
        ConfigProvider.fromMap(new Map(Object.entries(env)))
      )
    )
  );

const QUEUE_URL = { MAIL_QUEUE_URL: "http://sqs/000/mail-sync.fifo" };

test("the job timeout defaults to ten minutes", () => {
  const config = read(QUEUE_URL);
  expect(Either.isRight(config) && config.right.jobTimeoutSeconds).toBe(600);
});

test("the job timeout reads JOB_TIMEOUT_SECONDS", () => {
  const config = read({ ...QUEUE_URL, JOB_TIMEOUT_SECONDS: "90" });
  expect(Either.isRight(config) && config.right.jobTimeoutSeconds).toBe(90);
});

test("a malformed JOB_TIMEOUT_SECONDS fails the queue config", () => {
  expect(
    Either.isLeft(read({ ...QUEUE_URL, JOB_TIMEOUT_SECONDS: "10m" }))
  ).toBe(true);
});
