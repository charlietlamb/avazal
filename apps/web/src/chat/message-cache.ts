import type { ReadCursor } from "@avazal/schema/chat";
import type {
  ActivityPage,
  MessagePage,
  SidebarPage,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage, Reaction } from "@avazal/schema/chat-message";
import { EMPTY_RICH_TEXT, type RichText } from "@avazal/schema/chat-rich-text";
import type { MessageList } from "@avazal/schema/chat-surfaces";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import { isMessageAt, type MessageKey } from "@/chat/message-key";
import { isUnreadFor } from "@/chat/stream-items";

export type MessageUpdate = (message: ChatMessage) => ChatMessage;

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

const updateIn = (
  messages: readonly ChatMessage[],
  key: MessageKey,
  update: MessageUpdate
): readonly ChatMessage[] => {
  const index = messages.findIndex(isMessageAt(key));
  const target = messages[index];
  return target === undefined ? messages : messages.with(index, update(target));
};

const updateOne = (
  message: ChatMessage,
  key: MessageKey,
  update: MessageUpdate
) => (isMessageAt(key)(message) ? update(message) : message);

export const updateMessagePage = (
  page: MessagePage,
  key: MessageKey,
  update: MessageUpdate
): MessagePage => {
  const messages = updateIn(page.messages, key, update);
  return messages === page.messages ? page : { ...page, messages };
};

export const updateThreadPage = <Page extends ThreadPage>(
  page: Page,
  key: MessageKey,
  update: MessageUpdate
): Page => {
  const root = updateOne(page.root, key, update);
  const replies = updateIn(page.replies, key, update);
  return root === page.root && replies === page.replies
    ? page
    : { ...page, root, replies };
};

const mapChanged = <Item>(
  items: readonly Item[],
  update: (item: Item) => Item
): readonly Item[] => {
  let changed = false;
  const next = items.map((item) => {
    const updated = update(item);
    changed ||= updated !== item;
    return updated;
  });
  return changed ? next : items;
};

export const updateThreadsPage = (
  page: ThreadsPage,
  key: MessageKey,
  update: MessageUpdate
): ThreadsPage => {
  const threads = mapChanged(page.threads, (thread) =>
    updateThreadPage(thread, key, update)
  );
  return threads === page.threads ? page : { ...page, threads };
};

const updateActivityPage = (
  page: ActivityPage,
  key: MessageKey,
  update: MessageUpdate
): ActivityPage => {
  const items = mapChanged(page.items, (item) => {
    const message = updateOne(item.message, key, update);
    return message === item.message ? item : { ...item, message };
  });
  return items === page.items ? page : { ...page, items };
};

export const messageScope = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId
): readonly QueryKey[] => [
  chatKeys.messages(workspaceId, conversationId),
  chatKeys.replies(workspaceId, conversationId),
  chatKeys.threads(workspaceId),
  chatKeys.activity(workspaceId),
];

export const patchCachedMessage = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  key: MessageKey,
  update: MessageUpdate
) => {
  queryClient.setQueriesData<MessagePage>(
    { queryKey: chatKeys.messages(workspaceId, key.conversationId) },
    (page) => page && updateMessagePage(page, key, update)
  );
  queryClient.setQueriesData<ThreadPage>(
    { queryKey: chatKeys.replies(workspaceId, key.conversationId) },
    (page) => page && updateThreadPage(page, key, update)
  );
  queryClient.setQueriesData<ThreadsPage>(
    { queryKey: chatKeys.threads(workspaceId) },
    (page) => page && updateThreadsPage(page, key, update)
  );
  queryClient.setQueriesData<ActivityPage>(
    { queryKey: chatKeys.activity(workspaceId) },
    (page) => page && updateActivityPage(page, key, update)
  );
};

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
