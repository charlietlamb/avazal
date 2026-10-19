import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { makeTestQueue } from "@avazal/testing/test-queue";
import { Effect, Layer } from "effect";
import {
  type Delivery,
  isFifoQueue,
  JobQueue,
  makeJobQueue,
  Outcome,
} from "../src/job-queue";

const StandardQueue = Layer.scoped(
  JobQueue,
  Effect.flatMap(makeTestQueue("standard"), (queue) =>
    makeJobQueue(queue.client, {
      queueUrl: queue.queueUrl,
      waitTimeSeconds: 1,
      visibilityTimeoutSeconds: 2,
      batchSize: 10,
      concurrency: 2,
    })
  )
);

const wait = (millis: number) =>
  Effect.promise(() => new Promise((resolve) => setTimeout(resolve, millis)));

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
        yield* wait(100);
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
});
