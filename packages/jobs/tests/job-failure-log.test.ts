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
  expect(logged).not.toContain("canary");
});

const logsFrom = (
  body: string,
  handle: () => Effect.Effect<Outcome, unknown>,
  until: string,
  receiveCount = 1
) =>
  Effect.gen(function* () {
    const lines: string[] = [];
    const seen = yield* Deferred.make<void>();
    const capture = Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
      if (line.includes(until)) {
        Deferred.unsafeDone(seen, Effect.void);
      }
    });
    const client = new SQSClient({ region: "us-east-2" });
    let delivered = false;
    spyOn(client, "send").mockImplementation((command: object) => {
      if (command instanceof ReceiveMessageCommand && !delivered) {
        delivered = true;
        return Promise.resolve({
          Messages: [
            {
              ...canaryMessage,
              Body: body,
              Attributes: { ApproximateReceiveCount: String(receiveCount) },
            },
          ],
        });
      }
      return Promise.resolve({ Messages: [] });
    });
    const queue = yield* makeJobQueue(client, {
      batchSize: 1,
      concurrency: 1,
      queueUrl: "http://127.0.0.1:4566/000000000000/test",
      visibilityTimeoutSeconds: 60,
      waitTimeSeconds: 0,
    });
    const consumer = yield* Effect.fork(
      queue
        .consume(handle)
        .pipe(Effect.provide(Logger.replace(Logger.defaultLogger, capture)))
    );
    yield* Deferred.await(seen);
    yield* Fiber.interrupt(consumer);
    return lines.join("\n");
  }).pipe(Effect.runPromise);

test("a failed job logs its job tag and the defect", async () => {
  const logged = await logsFrom(
    JSON.stringify({ _tag: "ChatSweep" }),
    () => Effect.die(new Error("sweep exploded")),
    "job failed"
  );
  expect(logged).toContain("job=ChatSweep");
  expect(logged).toContain("failure=defect:Error");
  expect(logged).toContain("sweep exploded");
});

test("logs written while handling a job carry its job tag", async () => {
  const logged = await logsFrom(
    JSON.stringify({ _tag: "ChatHistoryStep", accountId: "canary-payload" }),
    () =>
      Effect.logInfo("job deferred, rate limited").pipe(
        Effect.as(Outcome.Done())
      ),
    "job deferred"
  );
  expect(logged).toContain("job=ChatHistoryStep");
  expect(logged).not.toContain("canary");
});

const unknownTag = () =>
  Effect.as(
    Schema.decodeUnknown(Schema.parseJson(Schema.TaggedStruct("Known", {})))(
      JSON.stringify({ _tag: "TrackRun" })
    ),
    Outcome.Done()
  );

test("an undecodable job warns with its tag and receive count while it retries", async () => {
  const logged = await logsFrom(
    JSON.stringify({ _tag: "TrackRun" }),
    unknownTag,
    "job failed"
  );
  expect(logged).toContain("level=WARN");
  expect(logged).toContain("job=TrackRun");
  expect(logged).toContain("receiveCount=1");
  expect(logged).toContain("retryInSeconds=15");
});

test("an undecodable job logs an error on the receive that dead-letters it", async () => {
  const logged = await logsFrom(
    JSON.stringify({ _tag: "TrackRun" }),
    unknownTag,
    "dead-lettering",
    5
  );
  expect(logged).toContain("level=ERROR");
  expect(logged).toContain("job=TrackRun");
  expect(logged).toContain("receiveCount=5");
});
