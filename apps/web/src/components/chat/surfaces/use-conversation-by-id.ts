import type { ConversationId } from "@avazal/schema/chat/ids";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useConversationById() {
  const { conversations } = useChatDirectory();
  const byId = new Map(
    [...conversations.values()].map(
      (conversation) => [conversation.id, conversation] as const
    )
  );
  return (conversationId: ConversationId) => byId.get(conversationId);
}
