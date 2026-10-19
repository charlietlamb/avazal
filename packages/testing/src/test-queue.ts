import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import { Config, Context, Effect, Layer, Random } from "effect";

export const TEST_QUEUE_PREFIX = "test-";
export const MAX_RECEIVES = 5;

export const localstackUrl = Config.string("LOCALSTACK_URL").pipe(
  Config.withDefault("http://127.0.0.1:4566")
);

export const localstackClient = (endpoint: string) =>
  new SQSClient({
    endpoint,
    region: "us-east-2",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });

export interface TestQueueShape {
  readonly client: SQSClient;
  readonly deadLetterQueueUrl: string;
  readonly queueUrl: string;
}

export class TestQueue extends Context.Tag("@avazal/testing/TestQueue")<
  TestQueue,
  TestQueueShape
>() {}

const createFifoQueue = (
  client: SQSClient,
  name: string,
  attributes: Record<string, string> = {}
) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const created = await client.send(
        new CreateQueueCommand({
          QueueName: name,
          Attributes: { FifoQueue: "true", ...attributes },
        })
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

export const TestQueueLive = Layer.scoped(
  TestQueue,
  Effect.gen(function* () {
    const endpoint = yield* localstackUrl;
    const client = yield* Effect.acquireRelease(
      Effect.sync(() => localstackClient(endpoint)),
      (client) => Effect.sync(() => client.destroy())
    );
    const suffix = (yield* Random.nextIntBetween(0, 2 ** 31)).toString(36);
    const deadLetterQueueUrl = yield* createFifoQueue(
      client,
      `${TEST_QUEUE_PREFIX}${suffix}-dlq.fifo`
    );
    const deadLetterArn = yield* queueArn(client, deadLetterQueueUrl);
    const queueUrl = yield* createFifoQueue(
      client,
      `${TEST_QUEUE_PREFIX}${suffix}.fifo`,
      {
        RedrivePolicy: JSON.stringify({
          deadLetterTargetArn: deadLetterArn,
          maxReceiveCount: MAX_RECEIVES,
        }),
      }
    );
    return { client, queueUrl, deadLetterQueueUrl };
  })
);
