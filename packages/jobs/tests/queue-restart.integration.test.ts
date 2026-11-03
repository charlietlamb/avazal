import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import {
  localstackSqs,
  localstackUrl,
  randomSuffix,
} from "@avazal/testing/localstack";
import { TEST_QUEUE_PREFIX } from "@avazal/testing/test-queue";
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import { Effect, Layer } from "effect";
import { makeJobQueue, Outcome } from "../src/job-queue";

const wait = (millis: number) =>
  Effect.promise(() => new Promise((resolve) => setTimeout(resolve, millis)));

const createQueue = (client: SQSClient, name: string) =>
  Effect.promise(async () => {
    const created = await client.send(
      new CreateQueueCommand({ QueueName: name })
    );
    return created.QueueUrl ?? "";
  });

const deleteQueue = (client: SQSClient, queueUrl: string) =>
  Effect.promise(() =>
    client.send(new DeleteQueueCommand({ QueueUrl: queueUrl }))
  ).pipe(Effect.ignore);

it.live(Layer.empty, 90_000)("JobQueue across a LocalStack restart", (it) => {
  it.effect(
    "keeps polling while the queue is gone and takes new work once it is back",
    () =>
      Effect.gen(function* () {
        const client = yield* Effect.acquireRelease(
          Effect.map(localstackUrl, localstackSqs),
          (sqs) => Effect.sync(() => sqs.destroy())
        );
        const name = `${TEST_QUEUE_PREFIX}restart-${yield* randomSuffix}`;
        const queueUrl = yield* Effect.acquireRelease(
          createQueue(client, name),
          (url) => deleteQueue(client, url)
        );
        const queue = yield* makeJobQueue(client, {
          queueUrl,
          waitTimeSeconds: 1,
          visibilityTimeoutSeconds: 5,
          batchSize: 10,
          concurrency: 3,
        });
        const seen: string[] = [];
        yield* Effect.forkScoped(
          queue.consume((delivery) =>
            Effect.sync(() => {
              seen.push(delivery.body);
              return Outcome.Done();
            })
          )
        );
        yield* queue.send({
          groupId: "g",
          deduplicationId: "a",
          body: "before",
        });
        while (!seen.includes("before")) {
          yield* wait(100);
        }

        yield* deleteQueue(client, queueUrl);
        yield* wait(3000);
        const lostSend = yield* Effect.either(
          queue.send({ groupId: "g", deduplicationId: "b", body: "lost" })
        );
        expect(yield* createQueue(client, name)).toBe(queueUrl);
        yield* queue.send({
          groupId: "g",
          deduplicationId: "c",
          body: "after",
        });
        const start = Date.now();
        while (!seen.includes("after") && Date.now() - start < 60_000) {
          yield* wait(200);
        }

        expect(lostSend._tag).toBe("Left");
        expect(seen).toEqual(["before", "after"]);
      }).pipe(Effect.scoped)
  );
});
