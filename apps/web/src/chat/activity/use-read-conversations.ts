import type { ConversationId } from "@avazal/schema/chat/ids";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useReadConversations() {
  const { workspaceId } = useChatDirectory();
  const markConversationRead = useMarkConversationRead();
  return (ids: readonly ConversationId[]) => {
    if (workspaceId === null) {
      return;
    }
    for (const conversationId of ids) {
      markConversationRead({ conversationId, workspaceId });
    }
  };
}
