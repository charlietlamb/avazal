import type { ReadCursor } from "@avazal/schema/chat";
import type {
  ActivityPage,
  MessagePage,
  SidebarPage,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage, Reaction } from "@avazal/schema/chat-message";
import { EMPTY_RICH_TEXT, type RichText } from "@avazal/schema/chat-rich-text";
import type { MessageList } from "@avazal/schema/chat-surfaces";
import { isUnreadFor } from "@/chat/stream-items";

export interface MessageRef {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
}

export type MessageUpdate = (message: ChatMessage) => ChatMessage;

export const refOf = (message: ChatMessage): MessageRef => ({
  conversationId: message.conversationId,
  messageId: message.id,
});

const withoutMember = (
  reaction: Reaction,
  me: ExternalId
): readonly Reaction[] => {
  const memberIds = reaction.memberIds.filter((id) => id !== me);
  const count =
    reaction.count - (memberIds.length < reaction.memberIds.length ? 1 : 0);
  return count === 0 ? [] : [{ ...reaction, count, memberIds }];
};

const withMember = (reaction: Reaction, me: ExternalId): Reaction =>
  reaction.memberIds.includes(me)
    ? reaction
    : {
        ...reaction,
        count: reaction.count + 1,
        memberIds: [...reaction.memberIds, me],
      };

export const reacted =
  (emoji: string, me: ExternalId, on: boolean): MessageUpdate =>
  (message) => {
    const existing = message.reactions.some((r) => r.emoji === emoji);
    if (on && !existing) {
      return {
        ...message,
        reactions: [...message.reactions, { emoji, count: 1, memberIds: [me] }],
      };
    }
    return {
      ...message,
      reactions: message.reactions.flatMap((reaction) => {
        if (reaction.emoji !== emoji) {
          return [reaction];
        }
        return on ? [withMember(reaction, me)] : withoutMember(reaction, me);
      }),
    };
  };

export const tombstoned =
  (at: Date): MessageUpdate =>
  (message) => ({
    ...message,
    content: EMPTY_RICH_TEXT,
    attachments: [],
    files: [],
    reactions: [],
    pinned: false,
    deletedAt: at,
  });

export const pinnedAs =
  (pinned: boolean): MessageUpdate =>
  (message) => ({ ...message, pinned });

export const withPin = (
  pins: MessageList,
  message: ChatMessage,
  pinned: boolean
): MessageList => {
  const others = pins.messages.filter((pin) => pin.id !== message.id);
  return {
    ...pins,
    messages: pinned ? [{ ...message, pinned }, ...others] : others,
  };
};

export const edited =
  (content: RichText, at: Date): MessageUpdate =>
  (message) => ({ ...message, content, editedAt: at });

const matches = (ref: MessageRef) => (message: ChatMessage) =>
  message.conversationId === ref.conversationId && message.id === ref.messageId;

const updateIn = (
  messages: readonly ChatMessage[],
  ref: MessageRef,
  update: MessageUpdate
) => {
  const isTarget = matches(ref);
  return messages.some(isTarget)
    ? messages.map((message) => (isTarget(message) ? update(message) : message))
    : messages;
};

const updateOne = (
  message: ChatMessage,
  ref: MessageRef,
  update: MessageUpdate
) => (matches(ref)(message) ? update(message) : message);

export const updateMessagePage = (
  page: MessagePage,
  ref: MessageRef,
  update: MessageUpdate
): MessagePage => ({
  ...page,
  messages: updateIn(page.messages, ref, update),
});

export const updateThreadPage = <Page extends ThreadPage>(
  page: Page,
  ref: MessageRef,
  update: MessageUpdate
): Page => ({
  ...page,
  root: updateOne(page.root, ref, update),
  replies: updateIn(page.replies, ref, update),
});

export const updateThreadsPage = (
  page: ThreadsPage,
  ref: MessageRef,
  update: MessageUpdate
): ThreadsPage => ({
  ...page,
  threads: page.threads.map((thread) => updateThreadPage(thread, ref, update)),
});

export const updateActivityPage = (
  page: ActivityPage,
  ref: MessageRef,
  update: MessageUpdate
): ActivityPage => ({
  ...page,
  items: page.items.map((item) => ({
    ...item,
    message: updateOne(item.message, ref, update),
  })),
});

export const cursorAt = (message: ChatMessage): ReadCursor => ({
  conversationId: message.conversationId,
  messageId: message.id,
  at: message.sentAt,
});

export const unreadTarget = (
  messages: readonly ChatMessage[],
  messageId: ExternalId
): ChatMessage | null => {
  const index = messages.findIndex((message) => message.id === messageId);
  return index > 0 ? (messages[index - 1] ?? null) : null;
};

export const unreadCount = (
  messages: readonly ChatMessage[],
  cursor: ReadCursor,
  me: ExternalId | null
) => messages.filter(isUnreadFor(cursor, me)).length;

export const readsThrough = (
  cursor: ReadCursor | null,
  message: ChatMessage
): boolean =>
  cursor !== null &&
  (cursor.messageId === message.id ||
    cursor.at.getTime() >= message.sentAt.getTime());

export const withReadCursor = (
  page: MessagePage,
  cursor: ReadCursor
): MessagePage => ({ ...page, readCursor: cursor });

export const withSidebarUnread = (
  page: SidebarPage,
  conversationId: ConversationId,
  unread: number
): SidebarPage => ({
  ...page,
  rows: page.rows.map((row) =>
    row.conversation.id === conversationId
      ? { ...row, unread, mentions: unread === 0 ? 0 : row.mentions }
      : row
  ),
});
