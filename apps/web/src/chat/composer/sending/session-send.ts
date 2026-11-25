import type { RecordSentRequest } from "@avazal/schema/chat/api/write";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { DesktopBridge } from "@avazal/schema/desktop/bridge";
import { SendMessage } from "@avazal/schema/desktop/slack/slack-message-requests";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { SentNotStored } from "@/chat/composer/sending/send-failure";
import { askSlack, isRefused } from "@/lib/desktop/ask-slack";

const PENDING_PREFIX = /^pending:/;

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

const sendRequest = (entry: OutboxEntry, externalId: ExternalId) =>
  new SendMessage({
    workspaceId: entry.workspaceId,
    conversationId: externalId,
    content: entry.content,
    threadRootId: entry.threadRootId,
    broadcast: entry.broadcast,
    clientMessageId: entry.id.replace(PENDING_PREFIX, ""),
  });

export const sendThroughSession =
  ({ call, record, send, target }: SessionSendPorts) =>
  async (entry: OutboxEntry, delivered: () => void): Promise<ChatMessage> => {
    const conversation = target(entry);
    if (call === undefined || conversation === null || entry.files.length > 0) {
      return send(entry);
    }
    const sent = await askSlack(
      call,
      sendRequest(entry, conversation.externalId)
    ).catch((error: unknown) => {
      if (isRefused(error)) {
        return null;
      }
      throw new SessionSendUnconfirmed(
        error instanceof Error ? error.message : ""
      );
    });
    if (sent === null) {
      return send(entry);
    }
    delivered();
    return record(entry.conversationId, { message: sent.message }).catch(() => {
      throw new SentNotStored(sent.messageId);
    });
  };
