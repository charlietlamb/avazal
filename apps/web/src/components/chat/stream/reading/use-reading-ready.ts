import type { Conversation } from "@avazal/schema/chat/chat";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { messagesQuery } from "@/chat/data/chat-queries";

export function useReadingReady(conversation: Conversation) {
  const client = useQueryClient();
  const options = messagesQuery(conversation.workspaceId, conversation.id);
  const cached = client.getQueryState(options.queryKey) !== undefined;
  const query = useQuery({
    ...options,
    enabled: cached,
    refetchOnMount: "always",
  });
  return (
    !cached ||
    (query.isFetchedAfterMount && query.isSuccess && !query.isFetching)
  );
}
