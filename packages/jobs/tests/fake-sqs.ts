import { spyOn } from "bun:test";
import {
  type Message,
  ReceiveMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";

export interface Sent {
  readonly input: Record<string, unknown>;
  readonly name: string;
}

export const fakeSqs = (
  message: Message | undefined,
  onSend: (name: string) => void = () => undefined
) => {
  const sent: Sent[] = [];
  const client = new SQSClient({ region: "us-east-2" });
  let delivered = message === undefined;
  spyOn(client, "send").mockImplementation(((
    command: { input: Record<string, unknown> },
    options?: { abortSignal?: AbortSignal }
  ) => {
    sent.push({ name: command.constructor.name, input: command.input });
    onSend(command.constructor.name);
    if (command instanceof ReceiveMessageCommand) {
      if (!delivered) {
        delivered = true;
        return Promise.resolve({ Messages: [message] });
      }
      return new Promise((_resolve, reject) =>
        options?.abortSignal?.addEventListener("abort", () =>
          reject(new Error("aborted"))
        )
      );
    }
    return Promise.resolve({});
  }) as never);
  return { client, sent };
};

export const message = (
  receiveCount: number,
  attributes?: Message["MessageAttributes"]
): Message => ({
  MessageId: "msg_1",
  ReceiptHandle: "receipt_1",
  Body: '{"_tag":"Job"}',
  Attributes: {
    ApproximateReceiveCount: String(receiveCount),
    MessageGroupId: "group",
  },
  ...(attributes === undefined ? {} : { MessageAttributes: attributes }),
});

export const inputOf = (sent: readonly Sent[], name: string) =>
  sent.find((entry) => entry.name === name)?.input;
