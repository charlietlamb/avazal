import type { ConversationId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { sidebarQuery } from "@/chat/chat-queries";
import { useChatDirectory } from "@/components/chat/chat-context";

export function useConversationMuted(conversationId: ConversationId): boolean {
  const { workspaceId } = useChatDirectory();
  const { data } = useQuery({
    ...sidebarQuery(workspaceId),
    select: (page) =>
      page.rows.some(
        (row) => row.conversation.id === conversationId && row.muted
      ),
  });
  return data ?? false;
}
