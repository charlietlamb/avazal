import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { LaterKey } from "@avazal/schema/chat/messages/saved";

export type MessageKey = LaterKey;

export const messageKeyOf = (message: ChatMessage): MessageKey => ({
  conversationId: message.conversationId,
  messageId: message.id,
});

export const sameMessageKey = (left: MessageKey, right: MessageKey) =>
  left.conversationId === right.conversationId &&
  left.messageId === right.messageId;

export const isMessageAt =
  (key: MessageKey) =>
  (message: ChatMessage): boolean =>
    message.conversationId === key.conversationId &&
    message.id === key.messageId;
