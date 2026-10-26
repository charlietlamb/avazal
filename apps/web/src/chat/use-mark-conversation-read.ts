import type { SidebarPage } from "@avazal/schema/chat-api";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { messagesQuery, sidebarQuery } from "@/chat/chat-queries";
import { markRead } from "@/chat/chat-write-api";
import { withSidebarUnread } from "@/chat/message-cache";

interface ConversationRef {
  readonly conversationId: ConversationId;
  readonly workspaceId: ChatWorkspaceId;
}

export function useMarkConversationRead() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async ({ conversationId, workspaceId }: ConversationRef) => {
      const page = await queryClient.ensureQueryData(
        messagesQuery(workspaceId, conversationId)
      );
      const latest = page.messages.at(-1);
      if (latest !== undefined) {
        await markRead({ conversationId, messageId: latest.id, unread: false });
      }
    },
    onMutate: ({ conversationId, workspaceId }: ConversationRef) =>
      queryClient.setQueryData<SidebarPage>(
        sidebarQuery(workspaceId).queryKey,
        (page) => page && withSidebarUnread(page, conversationId, 0)
      ),
    onSettled: (_data, _error, { workspaceId }) =>
      queryClient.invalidateQueries({
        queryKey: sidebarQuery(workspaceId).queryKey,
      }),
  });
  return (ref: ConversationRef) => mutation.mutate(ref);
}
