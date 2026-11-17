import { expect, spyOn, test } from "bun:test";
import {
  type Message,
  ReceiveMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import { Deferred, Effect, Fiber, Logger, Schema } from "effect";
import { makeJobQueue, Outcome } from "../src/job-queue";

const CANARY_BODY = JSON.stringify({ accountId: "canary-payload" });

const canaryMessage: Message = {
  MessageId: "msg_1",
  ReceiptHandle: "receipt_1",
  Body: CANARY_BODY,
  Attributes: { ApproximateReceiveCount: "1" },
};

const fakeSqs = (): SQSClient => {
  const client = new SQSClient({ region: "us-east-2" });
  let delivered = false;
  spyOn(client, "send").mockImplementation((command: object) => {
    if (command instanceof ReceiveMessageCommand && !delivered) {
      delivered = true;
      return Promise.resolve({ Messages: [canaryMessage] });
    }
    return Promise.resolve({ Messages: [] });
  });
  return client;
};

const decodeJob = Schema.decodeUnknown(
  Schema.parseJson(Schema.Struct({ accountId: Schema.Number }))
);

test("a job that fails to decode logs the error tag, not the payload", async () => {
  const lines: string[] = [];
  const logged = await Effect.runPromise(
    Effect.gen(function* () {
      const failedLogged = yield* Deferred.make<void>();
      const capture = Logger.map(Logger.logfmtLogger, (line) => {
        lines.push(line);
        if (line.includes("job failed")) {
          Deferred.unsafeDone(failedLogged, Effect.void);
        }
      });
      const queue = yield* makeJobQueue(fakeSqs(), {
        batchSize: 1,
        concurrency: 1,
        queueUrl: "http://127.0.0.1:4566/000000000000/test",
        visibilityTimeoutSeconds: 60,
        waitTimeSeconds: 0,
      });
      const consumer = yield* Effect.fork(
        queue
          .consume((delivery) =>
            decodeJob(delivery.body).pipe(Effect.as(Outcome.Done()))
          )
          .pipe(Effect.provide(Logger.replace(Logger.defaultLogger, capture)))
      );
      yield* Deferred.await(failedLogged);
      yield* Fiber.interrupt(consumer);
      return lines.join("\n");
    })
  );
  expect(logged).toContain("failure=ParseError");
  expect(logged).toContain("receiveCount=1");
  expect(logged).toContain("job=unknown");
  expect(logged).not.toContain("reason=");
  expect(logged).not.toContain("canary");
});
