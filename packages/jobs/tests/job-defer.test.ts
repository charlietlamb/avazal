import { expect, spyOn, test } from "bun:test";
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  type Message,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import { Deferred, Duration, Effect, Fiber, Logger, TestContext } from "effect";
import { makeJobQueue, Outcome } from "../src/job-queue";

const FIFO_URL = "http://127.0.0.1:4566/000000000000/test.fifo";
const STANDARD_URL = "http://127.0.0.1:4566/000000000000/test";

interface Sent {
  readonly input: Record<string, unknown>;
  readonly name: string;
}

const fakeSqs = (
  message: Message | undefined,
  onSend: (name: string) => void = () => undefined
) => {
  const sent: Sent[] = [];
  const client = new SQSClient({ region: "us-east-2" });
  let delivered = message === undefined;
  spyOn(client, "send").mockImplementation(((
    command: { input: Record<string, unknown> },
    options?: { abortSignal?: AbortSignal }
  ) => {
    sent.push({ name: command.constructor.name, input: command.input });
    onSend(command.constructor.name);
    if (command instanceof ReceiveMessageCommand) {
      if (!delivered) {
        delivered = true;
        return Promise.resolve({ Messages: [message] });
      }
      return new Promise((_resolve, reject) =>
        options?.abortSignal?.addEventListener("abort", () =>
          reject(new Error("aborted"))
        )
      );
    }
    return Promise.resolve({});
  }) as never);
  return { client, sent };
};

const consumeOnce = (
  queueUrl: string,
  message: Message,
  outcome: Outcome,
  settles: string
) =>
  Effect.gen(function* () {
    const settled = yield* Deferred.make<void>();
    const { client, sent } = fakeSqs(message, (name) => {
      if (name === settles) {
        Deferred.unsafeDone(settled, Effect.void);
      }
    });
    const handled: string[] = [];
    const queue = yield* makeJobQueue(client, {
      batchSize: 1,
      concurrency: 1,
      queueUrl,
      visibilityTimeoutSeconds: 60,
      waitTimeSeconds: 0,
    });
    const consumer = yield* Effect.fork(
      queue.consume((delivery) =>
        Effect.sync(() => {
          handled.push(delivery.body);
          return outcome;
        })
      )
    );
    yield* Deferred.await(settled);
    yield* Fiber.interrupt(consumer);
    return { handled, sent };
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

const message = (
  receiveCount: number,
  attributes?: Message["MessageAttributes"]
): Message => ({
  MessageId: "msg_1",
  ReceiptHandle: "receipt_1",
  Body: '{"_tag":"Job"}',
  Attributes: {
    ApproximateReceiveCount: String(receiveCount),
    MessageGroupId: "group",
  },
  ...(attributes === undefined ? {} : { MessageAttributes: attributes }),
});

const deferUntil = (millis: number) => ({
  deferUntil: { DataType: "Number", StringValue: String(millis) },
});

const inputOf = (sent: readonly Sent[], name: string) =>
  sent.find((entry) => entry.name === name)?.input;

test("a message queued before deferUntil existed runs as it did", async () => {
  const { handled, sent } = await consumeOnce(
    FIFO_URL,
    message(1),
    Outcome.Done(),
    DeleteMessageCommand.name
  );

  expect(handled).toEqual(['{"_tag":"Job"}']);
  expect(inputOf(sent, ReceiveMessageCommand.name)).toMatchObject({
    MessageAttributeNames: ["deferUntil"],
  });
});

test("a message whose deferUntil has passed runs", async () => {
  const { handled } = await consumeOnce(
    FIFO_URL,
    message(2, deferUntil(0)),
    Outcome.Done(),
    DeleteMessageCommand.name
  );

  expect(handled).toEqual(['{"_tag":"Job"}']);
});

test("a message deferred into the future waits without running", async () => {
  const { handled, sent } = await consumeOnce(
    FIFO_URL,
    message(1, deferUntil(30_000)),
    Outcome.Done(),
    ChangeMessageVisibilityCommand.name
  );

  expect(handled).toEqual([]);
  expect(inputOf(sent, ChangeMessageVisibilityCommand.name)).toMatchObject({
    VisibilityTimeout: 30,
  });
});

test("a third deferral re-sends the same body with the deadline attached", async () => {
  const { sent } = await consumeOnce(
    FIFO_URL,
    message(3),
    Outcome.Defer(Duration.seconds(45)),
    DeleteMessageCommand.name
  );
  const resent = inputOf(sent, SendMessageCommand.name);

  expect(resent).toMatchObject({
    MessageBody: '{"_tag":"Job"}',
    MessageGroupId: "group",
    MessageDeduplicationId: "msg_1:3",
    MessageAttributes: deferUntil(45_000),
  });
  expect(resent?.DelaySeconds).toBeUndefined();
});

test("a still-waiting message keeps its deadline when it is re-sent", async () => {
  const { sent } = await consumeOnce(
    STANDARD_URL,
    message(4, deferUntil(20_000)),
    Outcome.Done(),
    DeleteMessageCommand.name
  );

  expect(inputOf(sent, SendMessageCommand.name)).toMatchObject({
    DelaySeconds: 20,
    MessageAttributes: deferUntil(20_000),
  });
});

const sendWithDelay = (queueUrl: string) =>
  Effect.gen(function* () {
    const { client, sent } = fakeSqs(undefined);
    const queue = yield* makeJobQueue(client, {
      batchSize: 1,
      concurrency: 1,
      queueUrl,
      visibilityTimeoutSeconds: 60,
      waitTimeSeconds: 0,
    });
    yield* queue.send({
      groupId: "group",
      deduplicationId: "dedupe",
      body: "later",
      delaySeconds: 5,
    });
    return inputOf(sent, SendMessageCommand.name);
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

test("a delayed send on a FIFO queue carries a deadline instead of DelaySeconds", async () => {
  const input = await sendWithDelay(FIFO_URL);

  expect(input?.DelaySeconds).toBeUndefined();
  expect(input).toMatchObject({ MessageAttributes: deferUntil(5000) });
});

test("a delayed send on a standard queue still uses DelaySeconds", async () => {
  const input = await sendWithDelay(STANDARD_URL);

  expect(input?.DelaySeconds).toBe(5);
  expect(input?.MessageAttributes).toBeUndefined();
});

test("a job interrupted by shutdown is released, not failed", async () => {
  const { sent, logged } = await Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const lines: string[] = [];
    const { client, sent } = fakeSqs(message(1));
    const queue = yield* makeJobQueue(client, {
      batchSize: 1,
      concurrency: 1,
      queueUrl: FIFO_URL,
      visibilityTimeoutSeconds: 60,
      waitTimeSeconds: 0,
    });
    const consumer = yield* Effect.fork(
      queue
        .consume(() =>
          Effect.zipRight(Deferred.succeed(started, undefined), Effect.never)
        )
        .pipe(
          Effect.provide(
            Logger.replace(
              Logger.defaultLogger,
              Logger.map(Logger.logfmtLogger, (line) => lines.push(line))
            )
          )
        )
    );
    yield* Deferred.await(started);
    yield* Fiber.interrupt(consumer);
    return { sent, logged: lines.join("\n") };
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

  expect(inputOf(sent, ChangeMessageVisibilityCommand.name)).toMatchObject({
    VisibilityTimeout: 0,
  });
  expect(sent.map(({ name }) => name)).not.toContain(DeleteMessageCommand.name);
  expect(logged).not.toContain("job failed");
});
