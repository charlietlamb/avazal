import { queryOptions } from "@tanstack/react-query";
import { fetchMessages, fetchReplies } from "@/chat/api/chat-api";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { chatKeys } from "@/chat/data/chat-keys";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const needsConfirmation = (entry: OutboxEntry) =>
  entry.status._tag === "Unconfirmed" || entry.status._tag === "Unsynced";

export const deliveryQuery = (entry: OutboxEntry) =>
  queryOptions({
    queryKey: chatKeys.delivery(
      entry.workspaceId,
      entry.conversationId,
      entry.threadRootId
    ),
    queryFn: async ({ signal }) =>
      entry.threadRootId === null
        ? (await fetchMessages(entry.conversationId, undefined, signal))
            .messages
        : (await fetchReplies(entry.conversationId, entry.threadRootId, signal))
            .replies,
    retry: false,
    staleTime: 0,
    meta: INLINE_ERRORS,
  });
