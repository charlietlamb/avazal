import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import { Context, Effect, Layer } from "effect";
import { localstackSqs, localstackUrl, randomSuffix } from "./localstack";

export const TEST_QUEUE_PREFIX = "test-";
export const MAX_RECEIVES = 5;

export interface TestQueueShape {
  readonly client: SQSClient;
  readonly deadLetterQueueUrl: string;
  readonly queueUrl: string;
}

export class TestQueue extends Context.Tag("@avazal/testing/TestQueue")<
  TestQueue,
  TestQueueShape
>() {}

export type TestQueueKind = "fifo" | "standard";

const createQueue = (
  client: SQSClient,
  name: string,
  attributes: Record<string, string>
) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const created = await client.send(
        new CreateQueueCommand({ QueueName: name, Attributes: attributes })
      );
      return created.QueueUrl ?? "";
    }),
    (queueUrl) =>
      Effect.promise(() =>
        client.send(new DeleteQueueCommand({ QueueUrl: queueUrl }))
      )
  );

const queueArn = (client: SQSClient, queueUrl: string) =>
  Effect.promise(async () => {
    const { Attributes } = await client.send(
      new GetQueueAttributesCommand({
        QueueUrl: queueUrl,
        AttributeNames: ["QueueArn"],
      })
    );
    return Attributes?.QueueArn ?? "";
  });

export const makeTestQueue = (kind: TestQueueKind) =>
  Effect.gen(function* () {
    const endpoint = yield* localstackUrl;
    const client = yield* Effect.acquireRelease(
      Effect.sync(() => localstackSqs(endpoint)),
      (client) => Effect.sync(() => client.destroy())
    );
    const suffix = yield* randomSuffix;
    const fifo = kind === "fifo";
    const name = (base: string) =>
      `${TEST_QUEUE_PREFIX}${base}${fifo ? ".fifo" : ""}`;
    const kindAttributes: Record<string, string> = fifo
      ? { FifoQueue: "true" }
      : {};
    const deadLetterQueueUrl = yield* createQueue(
      client,
      name(`${suffix}-dlq`),
      kindAttributes
    );
    const deadLetterArn = yield* queueArn(client, deadLetterQueueUrl);
    const queueUrl = yield* createQueue(client, name(suffix), {
      ...kindAttributes,
      RedrivePolicy: JSON.stringify({
        deadLetterTargetArn: deadLetterArn,
        maxReceiveCount: MAX_RECEIVES,
      }),
    });
    return { client, queueUrl, deadLetterQueueUrl } satisfies TestQueueShape;
  });

export const TestQueueLive = Layer.scoped(TestQueue, makeTestQueue("fifo"));
