import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchThread } from "@/chat/channels/conversation-prefetch";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export const useThreadPrefetch = (
  conversationId: ConversationId,
  rootId: ExternalId
) => {
  const { workspaceId } = useChatDirectory();
  const queryClient = useQueryClient();
  return () => {
    if (workspaceId !== null) {
      prefetchThread(queryClient, workspaceId, conversationId, rootId);
    }
  };
};
