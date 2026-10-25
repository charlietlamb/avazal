import type { ReadCursor } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { chatDay, chatDayKey } from "@/chat/chat-time";
import { rowKey } from "@/chat/composer/outbox";

export type StreamItem =
  | { readonly kind: "day"; readonly key: string; readonly label: string }
  | { readonly kind: "new"; readonly key: string }
  | {
      readonly kind: "message";
      readonly key: string;
      readonly message: ChatMessage;
    };

const authorId = (message: ChatMessage) =>
  message.author._tag === "Member" ? message.author.memberId : null;

export const isUnreadFor =
  (cursor: ReadCursor, me: ExternalId | null) => (message: ChatMessage) =>
    message.sentAt.getTime() > cursor.at.getTime() &&
    authorId(message) !== me &&
    message.kind !== "system" &&
    message.deletedAt === null;

const firstUnread = (
  messages: readonly ChatMessage[],
  cursor: ReadCursor | null,
  me: ExternalId | null
) => (cursor === null ? undefined : messages.find(isUnreadFor(cursor, me))?.id);

export const streamItems = (
  messages: readonly ChatMessage[],
  cursor: ReadCursor | null,
  me: ExternalId | null,
  now: Date,
  timeZone?: string
): readonly StreamItem[] => {
  const unreadId = firstUnread(messages, cursor, me);
  let day: string | null = null;
  return messages.flatMap((message): readonly StreamItem[] => {
    const key = chatDayKey(message.sentAt, timeZone);
    const divider: readonly StreamItem[] =
      key === day
        ? []
        : [
            {
              kind: "day",
              key: `day:${key}`,
              label: chatDay(message.sentAt, now, timeZone),
            },
          ];
    day = key;
    const line: readonly StreamItem[] =
      message.id === unreadId ? [{ kind: "new", key: "new" }] : [];
    return [
      ...divider,
      ...line,
      { kind: "message", key: rowKey(message.id), message },
    ];
  });
};
