import type { MessagePage } from "@avazal/schema/chat/api/read";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { fetchMessages } from "@/chat/api/chat-api";
import { chatKeys } from "@/chat/data/chat-keys";
import { OLDER_PAGE } from "@/chat/messages/message-window";

const OLDER_FRESH_MS = 5 * 60_000;

export const olderPageQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  before: ExternalId
) =>
  queryOptions({
    queryKey: chatKeys.olderPage(workspaceId, conversationId, before),
    queryFn: ({ signal }) =>
      fetchMessages(conversationId, { before, limit: OLDER_PAGE }, signal),
    staleTime: OLDER_FRESH_MS,
    gcTime: OLDER_FRESH_MS,
  });

export const freshOlderPage = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  before: ExternalId
): MessagePage | undefined => {
  const query = queryClient.getQueryCache().find<MessagePage>({
    queryKey: chatKeys.olderPage(workspaceId, conversationId, before),
    exact: true,
  });
  return query === undefined || query.isStaleByTime(OLDER_FRESH_MS)
    ? undefined
    : query.state.data;
};
