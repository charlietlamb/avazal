import {
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  type QueueAttributeName,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import { Context, Effect, Layer } from "effect";
import { localstackSqs, localstackUrl, randomSuffix } from "./localstack";
import {
  createQueue as createLocalQueue,
  queueArn as localQueueArn,
} from "./localstack-resources";

export const TEST_QUEUE_PREFIX = "test-";
const MAX_RECEIVES = 5;

export interface TestQueueShape {
  readonly client: SQSClient;
  readonly deadLetterQueueUrl: string;
  readonly queueUrl: string;
}

export class TestQueue extends Context.Tag("@avazal/testing/TestQueue")<
  TestQueue,
  TestQueueShape
>() {}

type TestQueueKind = "fifo" | "standard";

const createQueue = (
  client: SQSClient,
  name: string,
  attributes: Record<string, string>
) =>
  Effect.acquireRelease(
    Effect.promise(() => createLocalQueue(client, name, attributes)),
    (queueUrl) =>
      Effect.promise(() =>
        client.send(new DeleteQueueCommand({ QueueUrl: queueUrl }))
      )
  );

const queueArn = (client: SQSClient, queueUrl: string) =>
  Effect.promise(() => localQueueArn(client, queueUrl));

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

const BACKLOG: readonly QueueAttributeName[] = [
  "ApproximateNumberOfMessages",
  "ApproximateNumberOfMessagesNotVisible",
];

/* Waiting messages plus received-but-unacknowledged ones; delayed messages
   are left out because a job may schedule a recheck far past the test. */
export const queueBacklog = (queue: TestQueueShape) =>
  Effect.promise(() =>
    queue.client.send(
      new GetQueueAttributesCommand({
        QueueUrl: queue.queueUrl,
        AttributeNames: [...BACKLOG],
      })
    )
  ).pipe(
    Effect.map(({ Attributes }) =>
      BACKLOG.reduce(
        (total, name) => total + Number(Attributes?.[name] ?? 0),
        0
      )
    )
  );

export const queueDrained = (queue: TestQueueShape) =>
  Effect.map(queueBacklog(queue), (backlog) => backlog === 0);
