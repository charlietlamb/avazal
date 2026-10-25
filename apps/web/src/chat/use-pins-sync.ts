import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { messagesQuery } from "@/chat/chat-queries";
import { pinsKey } from "@/chat/surfaces-queries";

export function usePinsSync(
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  enabled: boolean
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const queryHash = hashKey(
      messagesQuery(workspaceId, conversationId).queryKey
    );
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.action.type === "invalidate" &&
        event.query.queryHash === queryHash
      ) {
        queryClient
          .invalidateQueries({ queryKey: pinsKey(workspaceId, conversationId) })
          .catch(() => undefined);
      }
    });
  }, [queryClient, workspaceId, conversationId, enabled]);
}
