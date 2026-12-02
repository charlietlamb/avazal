import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { QueryClient } from "@tanstack/react-query";
import {
  type OutboxEntry,
  settle,
  withReply,
  withStreamMessage,
} from "@/chat/composer/outbox/outbox";
import { withLandedReply } from "@/chat/composer/sending/thread-summary";
import { chatKeys } from "@/chat/data/chat-keys";
import { messagesQuery, repliesQuery } from "@/chat/data/chat-queries";
import { invalidateChat } from "@/chat/data/invalidate-chat";

const land = (
  queryClient: QueryClient,
  entry: OutboxEntry,
  message: ChatMessage
) => {
  const { threadRootId } = entry;
  const stream = messagesQuery(entry.workspaceId, entry.conversationId);
  if (threadRootId === null || entry.broadcast) {
    queryClient.setQueryData(stream.queryKey, (page) =>
      page === undefined ? page : withStreamMessage(page, message)
    );
  }
  if (threadRootId !== null) {
    queryClient.setQueryData(stream.queryKey, (page) =>
      page === undefined ? page : withLandedReply(page, threadRootId, message)
    );
    queryClient.setQueryData(
      repliesQuery(entry.workspaceId, entry.conversationId, threadRootId)
        .queryKey,
      (page) => (page === undefined ? page : withReply(page, message))
    );
  }
};

export const landEntry = (
  queryClient: QueryClient,
  entry: OutboxEntry,
  message: ChatMessage
) => {
  settle(entry.id, message.id);
  land(queryClient, entry, message);
  invalidateChat(queryClient, chatKeys.sent(entry.workspaceId)).catch(
    () => undefined
  );
};
