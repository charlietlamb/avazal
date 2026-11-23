import type { Conversation } from "@avazal/schema/chat/chat";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { messagesQuery } from "@/chat/data/chat-queries";
import { isRestoredMessage } from "@/data/device-cache/restored-messages";

export function useReadingReady(conversation: Conversation) {
  const client = useQueryClient();
  const options = messagesQuery(conversation.workspaceId, conversation.id);
  const cached = client.getQueryData(options.queryKey) !== undefined;
  const restored = isRestoredMessage(
    client.getQueryCache().find({ queryKey: options.queryKey, exact: true })
  );
  useQuery({
    ...options,
    enabled: cached,
    staleTime: restored ? 0 : options.staleTime,
    refetchOnMount: restored ? "always" : false,
  });
  return !restored;
}
