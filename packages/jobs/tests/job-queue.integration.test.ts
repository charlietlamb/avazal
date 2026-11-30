import { expect } from "bun:test";
import { TestQueue, type TestQueueShape } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { GetQueueAttributesCommand } from "@aws-sdk/client-sqs";
import { Cause, Clock, Duration, Effect, Logger, Schema } from "effect";
import {
  type Delivery,
  JobQueue,
  makeJobQueue,
  Outcome,
} from "../src/job-queue";
import { DEFAULT_RETRY_DELAYS_SECONDS } from "../src/job-queue-config";
import { TestJobQueue, testJobQueueConfig } from "../src/test-job-queue";

const QueueLive = TestJobQueue;

const deadLetterCount = ({ client, deadLetterQueueUrl }: TestQueueShape) =>
  Effect.promise(() =>
    client.send(
      new GetQueueAttributesCommand({
        QueueUrl: deadLetterQueueUrl,
        AttributeNames: ["ApproximateNumberOfMessages"],
      })
    )
  ).pipe(
    Effect.map((output) =>
      Number(output.Attributes?.ApproximateNumberOfMessages ?? 0)
    )
  );

const until = (check: Effect.Effect<boolean>, timeoutMillis = 15_000) =>
  Effect.gen(function* () {
    const start = Date.now();
    while (!(yield* check)) {
      if (Date.now() - start > timeoutMillis) {
        return yield* Effect.die("condition not met in time");
      }
      yield* Effect.sleep(Duration.millis(100));
    }
  });

const send = (groupId: string, body: string) =>
  Effect.flatMap(JobQueue, (queue) =>
    queue.send({ groupId, deduplicationId: `${groupId}:${body}`, body })
  );

it.live(QueueLive)("JobQueueSqs over LocalStack", (it) => {
  it.effect("runs one group in order and separate groups in parallel", () =>
    Effect.gen(function* () {
      const queue = yield* JobQueue;
      const log: string[] = [];
      let running = 0;
      let peak = 0;
      const perGroup = new Map<string, number>();
      let groupPeak = 0;
      const handle = (delivery: Delivery) =>
        Effect.gen(function* () {
          running += 1;
          peak = Math.max(peak, running);
          const inGroup = (perGroup.get(delivery.groupId) ?? 0) + 1;
          perGroup.set(delivery.groupId, inGroup);
          groupPeak = Math.max(groupPeak, inGroup);
          yield* Effect.sleep(Duration.millis(150));
          log.push(delivery.body);
          perGroup.set(delivery.groupId, inGroup - 1);
          running -= 1;
          return Outcome.Done();
        });

      for (const body of ["a1", "a2", "a3"]) {
        yield* send("order-a", body);
      }
      for (const body of ["b1", "b2"]) {
        yield* send("order-b", body);
      }
      yield* Effect.forkScoped(queue.consume(handle));
      yield* until(Effect.sync(() => log.length === 5));

      expect(log.filter((body) => body.startsWith("a"))).toEqual([
        "a1",
        "a2",
        "a3",
      ]);
      expect(log.filter((body) => body.startsWith("b"))).toEqual(["b1", "b2"]);
      expect(groupPeak).toBe(1);
      expect(peak).toBe(2);
    }).pipe(Effect.scoped)
  );

  it.effect("defers a message by the requested time", () =>
    Effect.gen(function* () {
      const queue = yield* JobQueue;
      const seen: number[] = [];
      const handle = () =>
        Effect.gen(function* () {
          seen.push(yield* Clock.currentTimeMillis);
          return seen.length === 1
            ? Outcome.Defer(Duration.seconds(3))
            : Outcome.Done();
        });

      yield* send("defer", "d1");
      yield* Effect.forkScoped(queue.consume(handle));
      yield* until(Effect.sync(() => seen.length === 2));

      expect((seen[1] ?? 0) - (seen[0] ?? 0)).toBeGreaterThanOrEqual(2900);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "re-sends a message deferred repeatedly instead of dead-lettering it",
    () =>
      Effect.gen(function* () {
        const queue = yield* JobQueue;
        const { client, deadLetterQueueUrl } = yield* TestQueue;
        const attemptedAt: number[] = [];
        const handle = () =>
          Effect.gen(function* () {
            attemptedAt.push(yield* Clock.currentTimeMillis);
            return attemptedAt.length <= 6
              ? Outcome.Defer(Duration.seconds(1))
              : Outcome.Done();
          });

        yield* send("deferred", "d-many");
        yield* Effect.forkScoped(queue.consume(handle));
        yield* until(
          Effect.sync(() => attemptedAt.length >= 7),
          30_000
        );
        const dead = yield* Effect.promise(() =>
          client.send(
            new GetQueueAttributesCommand({
              QueueUrl: deadLetterQueueUrl,
              AttributeNames: ["ApproximateNumberOfMessages"],
            })
          )
        );

        const gaps = attemptedAt
          .slice(1)
          .map((at, index) => at - (attemptedAt[index] ?? 0));
        expect(attemptedAt.length).toBeGreaterThanOrEqual(7);
        expect(gaps.every((gap) => gap >= 900)).toBe(true);
        expect(dead.Attributes?.ApproximateNumberOfMessages).toBe("0");
      }).pipe(Effect.scoped)
  );

  it.effect("holds a delayed message on a FIFO queue", () =>
    Effect.gen(function* () {
      const queue = yield* JobQueue;
      const sentAt = yield* Clock.currentTimeMillis;
      const received: number[] = [];
      yield* queue.send({
        groupId: "fifo-delay",
        deduplicationId: "fifo-delay",
        delaySeconds: 2,
        body: "later",
      });
      yield* Effect.forkScoped(
        queue.consume(() =>
          Effect.gen(function* () {
            received.push(yield* Clock.currentTimeMillis);
            return Outcome.Done();
          })
        )
      );
      yield* until(Effect.sync(() => received.length === 1));

      expect((received[0] ?? 0) - sentAt).toBeGreaterThanOrEqual(1900);
    }).pipe(Effect.scoped)
  );

  it.effect("moves a message that keeps failing to the dead-letter queue", () =>
    Effect.gen(function* () {
      const queue = yield* JobQueue;
      const deadLetters = deadLetterCount(yield* TestQueue);
      let receives = 0;
      const handle = () =>
        Effect.suspend(() => {
          receives += 1;
          return Effect.fail("poison");
        });

      yield* send("poison", "p1");
      yield* Effect.forkScoped(queue.consume(handle));
      yield* until(
        Effect.map(deadLetters, (count) => count === 1),
        25_000
      );

      expect([4, 5]).toContain(receives);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "dead-letters a body that never decodes within seconds despite the backoff",
    () =>
      Effect.gen(function* () {
        const testQueue = yield* TestQueue;
        const deadLetters = deadLetterCount(testQueue);
        const before = yield* deadLetters;
        const queue = yield* makeJobQueue(testQueue.client, {
          ...testJobQueueConfig(testQueue),
          retryDelaysSeconds: DEFAULT_RETRY_DELAYS_SECONDS,
        });
        const decode = Schema.decodeUnknown(
          Schema.parseJson(Schema.Struct({ id: Schema.Number }))
        );
        let receives = 0;
        const startedAt = Date.now();

        yield* send("undecodable", "never-decodes");
        yield* Effect.forkScoped(
          queue.consume((delivery) =>
            Effect.suspend(() => {
              receives += 1;
              return Effect.as(decode(delivery.body), Outcome.Done());
            })
          )
        );
        yield* until(
          Effect.map(deadLetters, (count) => count === before + 1),
          15_000
        );

        expect([4, 5]).toContain(receives);
        expect(Date.now() - startedAt).toBeLessThan(15_000);
      }).pipe(Effect.scoped)
  );

  it.effect("a queue that does not exist fails with the SQS cause", () =>
    Effect.gen(function* () {
      const { client, queueUrl } = yield* TestQueue;
      const missing = yield* makeJobQueue(client, {
        queueUrl: `${queueUrl}-missing`,
        waitTimeSeconds: 1,
        visibilityTimeoutSeconds: 2,
        batchSize: 1,
        concurrency: 2,
      });
      const logged: string[] = [];
      const capture = Logger.make<unknown, void>(({ message, cause }) => {
        logged.push(`${String(message)}: ${Cause.pretty(cause)}`);
      });

      const failure = yield* Effect.flip(
        missing.send({ groupId: "g", deduplicationId: "d", body: "b" })
      );
      yield* missing
        .consume(() => Effect.succeed(Outcome.Done()))
        .pipe(
          Effect.timeout("2500 millis"),
          Effect.ignore,
          Effect.provide(Logger.replace(Logger.defaultLogger, capture))
        );

      expect(failure.reason).toBe("send failed");
      expect(String(failure.cause)).toContain("QueueDoesNotExist");
      expect(logged.length).toBeGreaterThan(0);
      expect(logged.length).toBeLessThanOrEqual(4);
      expect(
        logged.every(
          (line) =>
            line.startsWith("job queue receive failed") &&
            line.includes("QueueDoesNotExist")
        )
      ).toBe(true);
    })
  );
});
