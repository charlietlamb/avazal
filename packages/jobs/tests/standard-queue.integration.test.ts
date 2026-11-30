import { expect } from "bun:test";
import { localstackSqs, localstackUrl } from "@avazal/testing/aws/localstack";
import { makeTestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { Array as Arr, Duration, Effect, Layer } from "effect";
import {
  type Delivery,
  delaySeconds,
  JobQueue,
  makeJobQueue,
  Outcome,
} from "../src/job-queue";
import { isFifoQueue } from "../src/sqs-messages";

const StandardQueue = Layer.scoped(
  JobQueue,
  Effect.flatMap(makeTestQueue("standard"), (queue) =>
    makeJobQueue(queue.client, {
      queueUrl: queue.queueUrl,
      waitTimeSeconds: 1,
      visibilityTimeoutSeconds: 2,
      retryDelaysSeconds: [1],
      batchSize: 10,
      concurrency: 2,
    })
  )
);

it.live(StandardQueue)("JobQueue on a standard queue", (it) => {
  it.effect("sends without group ids and settles each message on its own", () =>
    Effect.gen(function* () {
      const queue = yield* JobQueue;
      const seen: Delivery[] = [];
      let failedOnce = false;
      yield* queue.send({
        groupId: "acct",
        deduplicationId: "x",
        body: "fails-once",
      });
      yield* queue.send({ groupId: "acct", deduplicationId: "x", body: "ok" });
      yield* Effect.forkScoped(
        queue.consume((delivery) =>
          Effect.gen(function* () {
            seen.push(delivery);
            if (delivery.body === "fails-once" && !failedOnce) {
              failedOnce = true;
              return yield* Effect.fail("boom");
            }
            return Outcome.Done();
          })
        )
      );
      const start = Date.now();
      while (
        !(
          seen.filter((delivery) => delivery.body === "fails-once").length ===
            2 && seen.some((delivery) => delivery.body === "ok")
        ) &&
        Date.now() - start < 15_000
      ) {
        yield* Effect.sleep(Duration.millis(100));
      }

      const bodies = seen.map((delivery) => delivery.body).sort();
      const groups = new Set(seen.map((delivery) => delivery.groupId));
      expect(bodies).toEqual(["fails-once", "fails-once", "ok"]);
      expect(groups.has("acct")).toBe(false);
      expect(groups.size).toBe(2);
      expect(isFifoQueue("https://sqs/000/mail-sync.fifo")).toBe(true);
      expect(isFifoQueue("https://sqs/000/mail-ai")).toBe(false);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a standard queue holds a message for its DelaySeconds, clamped to 0..900",
    () =>
      Effect.gen(function* () {
        const queue = yield* JobQueue;
        const received: { body: string; at: number }[] = [];
        const sentAt = Date.now();
        yield* queue.send({
          groupId: "outbox",
          deduplicationId: "delayed",
          delaySeconds: 2,
          body: "delayed",
        });
        yield* Effect.forkScoped(
          queue.consume((delivery) =>
            Effect.sync(() => {
              received.push({ body: delivery.body, at: Date.now() });
              return Outcome.Done();
            })
          )
        );
        yield* Effect.sleep(Duration.millis(1000));
        const early = received.length;
        const start = Date.now();
        while (received.length === 0 && Date.now() - start < 10_000) {
          yield* Effect.sleep(Duration.millis(100));
        }

        expect(early).toBe(0);
        expect(received.map(({ body }) => body)).toEqual(["delayed"]);
        expect((received[0]?.at ?? 0) - sentAt).toBeGreaterThanOrEqual(1900);
        expect([-3, 0, 1.2, 900, 1200].map(delaySeconds)).toEqual([
          0, 0, 2, 900, 900,
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "sends a batch larger than one SQS call and delivers every message",
    () =>
      Effect.gen(function* () {
        const queue = yield* JobQueue;
        const sent = Arr.range(1, 23).map((index) => `batch-${index}`);
        const seen: string[] = [];
        yield* queue.sendBatch(
          sent.map((body) => ({ groupId: "acct", deduplicationId: body, body }))
        );
        yield* Effect.forkScoped(
          queue.consume((delivery) =>
            Effect.sync(() => {
              seen.push(delivery.body);
              return Outcome.Done();
            })
          )
        );
        const start = Date.now();
        while (seen.length < sent.length && Date.now() - start < 15_000) {
          yield* Effect.sleep(Duration.millis(100));
        }

        expect([...seen].sort()).toEqual([...sent].sort());
      }).pipe(Effect.scoped)
  );

  it.effect("names the SQS error when the queue does not exist", () =>
    Effect.gen(function* () {
      const endpoint = yield* localstackUrl;
      const missing = yield* makeJobQueue(localstackSqs(endpoint), {
        queueUrl: `${endpoint}/000000000000/missing-queue`,
        waitTimeSeconds: 0,
        visibilityTimeoutSeconds: 2,
        batchSize: 1,
        concurrency: 1,
      });

      const failure = yield* Effect.flip(
        missing.send({ groupId: "g", deduplicationId: "d", body: "x" })
      );

      expect(failure.reason).toBe("send failed");
      expect(String(failure.cause)).toContain("QueueDoesNotExist");
    })
  );
});
