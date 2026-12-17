import { expect, test } from "bun:test";
import { Deferred, Effect, Fiber, Tracer } from "effect";
import { type Delivery, makeJobQueue, Outcome } from "../src/job-queue";
import { fakeSqs } from "./fake-sqs";

test("each received batch ends its own consume span while the consumer keeps polling", async () => {
  const ended: string[] = [];
  const handled = await Effect.runPromise(
    Effect.gen(function* () {
      const done = yield* Deferred.make<void>();
      const tracer = Tracer.make({
        context: (f) => f(),
        span: (name, parent, context, links, startTime, kind) => ({
          _tag: "Span",
          name,
          spanId: name,
          traceId: "trace",
          parent,
          context,
          status: { _tag: "Started", startTime },
          attributes: new Map(),
          links,
          sampled: true,
          kind,
          attribute: () => undefined,
          event: () => undefined,
          addLinks: () => undefined,
          end: () => {
            ended.push(name);
            if (name === "JobQueue.consume") {
              Deferred.unsafeDone(done, Effect.void);
            }
          },
        }),
      });
      const { client } = fakeSqs({
        MessageId: "msg_1",
        ReceiptHandle: "receipt_1",
        Body: "{}",
        Attributes: { ApproximateReceiveCount: "1" },
      });
      const queue = yield* makeJobQueue(client, {
        batchSize: 1,
        concurrency: 1,
        queueUrl: "http://127.0.0.1:4566/000000000000/test",
        visibilityTimeoutSeconds: 60,
        waitTimeSeconds: 0,
      });
      let parentOfHandler = "";
      const consumer = yield* Effect.fork(
        queue
          .consume(() =>
            Effect.map(Effect.currentSpan, (span) => {
              parentOfHandler = span.name;
              return Outcome.Done();
            })
          )
          .pipe(Effect.withTracer(tracer))
      );
      yield* Deferred.await(done);
      const stillPolling = consumer.unsafePoll() === null;
      yield* Fiber.interrupt(consumer);
      return { parentOfHandler, stillPolling };
    })
  );
  expect(handled).toEqual({
    parentOfHandler: "JobQueue.consume",
    stillPolling: true,
  });
  expect(ended).toContain("JobQueue.consume");
});

test("separates broker receipt metadata from application queue age", async () => {
  const delivered = await Effect.runPromise(
    Effect.gen(function* () {
      const done = yield* Deferred.make<Delivery>();
      const { client, sent } = fakeSqs({
        MessageId: "msg_1",
        ReceiptHandle: "receipt_1",
        Body: "{}",
        Attributes: { ApproximateReceiveCount: "3", SentTimestamp: "1000" },
      });
      const queue = yield* makeJobQueue(client, {
        batchSize: 1,
        concurrency: 1,
        queueUrl: "http://127.0.0.1:4566/000000000000/test",
        visibilityTimeoutSeconds: 60,
        waitTimeSeconds: 0,
      });
      yield* Effect.forkScoped(
        queue.consume((delivery) =>
          Deferred.succeed(done, delivery).pipe(Effect.as(Outcome.Done()))
        )
      );
      const delivery = yield* Deferred.await(done);
      expect(sent[0]?.input.MessageSystemAttributeNames).toContain(
        "SentTimestamp"
      );
      return delivery;
    }).pipe(Effect.scoped)
  );
  expect(delivered.receivedAt ?? 0).toBeGreaterThanOrEqual(1000);
  expect(delivered).toMatchObject({
    receiveCount: 3,
    queueMessageId: "msg_1",
    sentAt: 1000,
  });
});
