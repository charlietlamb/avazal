import {
  DeleteMessageBatchCommand,
  ReceiveMessageCommand,
} from "@aws-sdk/client-sqs";
import { Effect } from "effect";
import { type AiJob, type AiLane, decodeAiJob } from "../../src/domain/jobs";
import { TestAiQueueResources } from "../../src/services/queue/test-ai-queue";

export const drainLane = (lane: AiLane) =>
  Effect.gen(function* () {
    const { client, queueUrl } = (yield* TestAiQueueResources)[lane];
    const jobs: AiJob[] = [];
    for (;;) {
      const received = yield* Effect.promise(() =>
        client.send(
          new ReceiveMessageCommand({
            QueueUrl: queueUrl,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: 1,
            VisibilityTimeout: 30,
          })
        )
      );
      const messages = received.Messages ?? [];
      if (messages.length === 0) {
        return jobs;
      }
      for (const message of messages) {
        jobs.push(yield* Effect.orDie(decodeAiJob(message.Body ?? "")));
      }
      yield* Effect.promise(() =>
        client.send(
          new DeleteMessageBatchCommand({
            QueueUrl: queueUrl,
            Entries: messages.map((message, index) => ({
              Id: `${index}`,
              ReceiptHandle: message.ReceiptHandle,
            })),
          })
        )
      );
    }
  });

export const drainAiJobs = drainLane("realtime");
