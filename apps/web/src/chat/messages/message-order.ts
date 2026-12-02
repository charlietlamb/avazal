import type { ReadCursor } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";

const compareMessageOrder = (
  leftAt: Date,
  leftId: ExternalId,
  rightAt: Date,
  rightId: ExternalId
): number => {
  const delta = leftAt.getTime() - rightAt.getTime();
  if (delta !== 0 || leftId === rightId) {
    return delta;
  }
  return leftId < rightId ? -1 : 1;
};

export const compareMessages = (left: ChatMessage, right: ChatMessage) =>
  compareMessageOrder(left.sentAt, left.id, right.sentAt, right.id);

export const messagesThrough = (
  messages: readonly ChatMessage[],
  through: ChatMessage | null
) =>
  through === null
    ? []
    : messages.filter((message) => compareMessages(message, through) <= 0);

export const isAfterReadCursor = (message: ChatMessage, cursor: ReadCursor) =>
  compareMessageOrder(message.sentAt, message.id, cursor.at, cursor.messageId) >
  0;
