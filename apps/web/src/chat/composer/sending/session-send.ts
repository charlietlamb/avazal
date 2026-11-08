import type { RecordSentRequest } from "@avazal/schema/chat/api/write";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { DesktopBridge } from "@avazal/schema/desktop/bridge";
import { DesktopCall } from "@avazal/schema/desktop/desktop";
import type { SlackSendOutcome } from "@avazal/schema/desktop/slack-send";
import { Option, Schema } from "effect";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { SentNotStored } from "@/chat/composer/sending/send-failure";

const { input: SendInput, output: SendOutput } = DesktopCall.sendSlackMessage;
const encodeRequest = Schema.encodeSync(SendInput);
const decodeOutcome = Schema.decodeUnknownOption(SendOutput);

const PENDING_PREFIX = /^pending:/;
const NOT_SENT: SlackSendOutcome = {
  _tag: "NotSent",
  reason: "the desktop app can't send through Slack",
};
const UNREADABLE: SlackSendOutcome = {
  _tag: "Unknown",
  reason: "the desktop app gave an answer Avazal can't read",
};

class SessionSendUnconfirmed extends Error {}

export interface SessionSendPorts {
  readonly call: DesktopBridge["call"];
  readonly record: (
    conversationId: ConversationId,
    body: RecordSentRequest
  ) => Promise<ChatMessage>;
  readonly send: (entry: OutboxEntry) => Promise<ChatMessage>;
  readonly target: (
    entry: OutboxEntry
  ) => { readonly externalId: ExternalId } | null;
}

const askDesktop = (
  call: NonNullable<DesktopBridge["call"]>,
  entry: OutboxEntry,
  externalId: ExternalId
): Promise<SlackSendOutcome> =>
  call(
    "sendSlackMessage",
    encodeRequest({
      workspaceId: entry.workspaceId,
      conversationId: externalId,
      content: entry.content,
      threadRootId: entry.threadRootId,
      broadcast: entry.broadcast,
      clientMessageId: entry.id.replace(PENDING_PREFIX, ""),
    })
  ).then(
    (answer) => Option.getOrElse(decodeOutcome(answer), () => UNREADABLE),
    () => NOT_SENT
  );

export const sendThroughSession =
  ({ call, record, send, target }: SessionSendPorts) =>
  async (entry: OutboxEntry): Promise<ChatMessage> => {
    const conversation = target(entry);
    if (call === undefined || conversation === null || entry.files.length > 0) {
      return send(entry);
    }
    const outcome = await askDesktop(call, entry, conversation.externalId);
    switch (outcome._tag) {
      case "Sent":
        return record(entry.conversationId, { message: outcome.message }).catch(
          () => {
            throw new SentNotStored(outcome.messageId);
          }
        );
      case "NotSent":
        return send(entry);
      default:
        throw new SessionSendUnconfirmed(outcome.reason);
    }
  };
