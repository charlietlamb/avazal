import type { ChatMessage } from "@avazal/schema/chat-message";
import type { QueryClient } from "@tanstack/react-query";
import { messagesQuery, repliesQuery } from "@/chat/chat-queries";
import {
  type OutboxEntry,
  settle,
  withReply,
  withStreamMessage,
} from "@/chat/composer/outbox";

const land = (
  queryClient: QueryClient,
  entry: OutboxEntry,
  message: ChatMessage
) => {
  if (entry.threadRootId === null || entry.broadcast) {
    queryClient.setQueryData(
      messagesQuery(entry.workspaceId, entry.conversationId).queryKey,
      (page) => (page === undefined ? page : withStreamMessage(page, message))
    );
  }
  if (entry.threadRootId !== null) {
    queryClient.setQueryData(
      repliesQuery(entry.workspaceId, entry.conversationId, entry.threadRootId)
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
};
