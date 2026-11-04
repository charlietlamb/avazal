import type {
  Message,
  ReceiveMessageCommandInput,
  SendMessageCommandInput,
} from "@aws-sdk/client-sqs";
import { Option } from "effect";
import type { JobQueueConfigShape } from "./job-queue-config";

const DEFER_UNTIL = "deferUntil";

export interface OutgoingMessage {
  readonly body: string;
  readonly deduplicationId: string;
  readonly deferUntil?: number;
  readonly delaySeconds?: number;
  readonly groupId: string;
}

export const isFifoQueue = (queueUrl: string) => queueUrl.endsWith(".fifo");

export const groupOf = (fifo: boolean, message: Message) =>
  fifo ? (message.Attributes?.MessageGroupId ?? "") : (message.MessageId ?? "");

export const receiveCountOf = (message: Message) =>
  Number(message.Attributes?.ApproximateReceiveCount ?? 1);

export const deferUntilOf = (message: Message): Option.Option<number> =>
  Option.fromNullable(
    message.MessageAttributes?.[DEFER_UNTIL]?.StringValue
  ).pipe(Option.map(Number), Option.filter(Number.isFinite));

export const sendMessageInput = (
  queueUrl: string,
  message: OutgoingMessage
): SendMessageCommandInput => {
  const fifo = isFifoQueue(queueUrl);
  return {
    QueueUrl: queueUrl,
    MessageBody: message.body,
    ...(fifo
      ? {
          MessageGroupId: message.groupId,
          MessageDeduplicationId: message.deduplicationId,
        }
      : {}),
    ...(fifo || message.delaySeconds === undefined
      ? {}
      : { DelaySeconds: message.delaySeconds }),
    ...(message.deferUntil === undefined
      ? {}
      : {
          MessageAttributes: {
            [DEFER_UNTIL]: {
              DataType: "Number",
              StringValue: String(message.deferUntil),
            },
          },
        }),
  };
};

export const receiveMessageInput = (
  config: JobQueueConfigShape
): ReceiveMessageCommandInput => ({
  QueueUrl: config.queueUrl,
  MaxNumberOfMessages: config.batchSize,
  WaitTimeSeconds: config.waitTimeSeconds,
  VisibilityTimeout: config.visibilityTimeoutSeconds,
  MessageSystemAttributeNames: ["MessageGroupId", "ApproximateReceiveCount"],
  MessageAttributeNames: [DEFER_UNTIL],
});
