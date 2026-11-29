import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { repliesQuery } from "@/chat/data/chat-queries";

export const linkedMessageQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  messageId: ExternalId | null
) =>
  queryOptions({
    queryKey: ["todo-message", workspaceId, conversationId, messageId],
    queryFn:
      conversationId !== null && messageId !== null
        ? async ({ client }) =>
            (
              await client.fetchQuery(
                repliesQuery(workspaceId, conversationId, messageId)
              )
            ).root
        : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
