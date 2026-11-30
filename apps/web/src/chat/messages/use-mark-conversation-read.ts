import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { markRead } from "@/chat/api/chat-write-api";
import { messagesQuery, sidebarQuery } from "@/chat/data/chat-queries";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import { withSidebarUnread } from "@/chat/messages/message-cache";
import { optimisticMutation } from "@/data/mutate";
import { MISSING_INLINE } from "@/errors/error-policy";

interface ConversationRef {
  readonly conversationId: ConversationId;
  readonly workspaceId: ChatWorkspaceId;
}

export const markConversationReadMutation = (
  queryClient: QueryClient,
  run: (ref: ConversationRef) => Promise<void>
) =>
  optimisticMutation<ConversationRef>(queryClient, {
    meta: MISSING_INLINE,
    run,
    settle: ({ workspaceId }) =>
      invalidateChat(queryClient, sidebarQuery(workspaceId).queryKey),
    scope: ({ workspaceId }) => [sidebarQuery(workspaceId).queryKey],
    patch: ({ conversationId, workspaceId }) =>
      queryClient.setQueryData<SidebarPage>(
        sidebarQuery(workspaceId).queryKey,
        (page) => page && withSidebarUnread(page, conversationId, 0)
      ),
  });

export function useMarkConversationRead() {
  const queryClient = useQueryClient();
  const mutation = useMutation(
    markConversationReadMutation(
      queryClient,
      async ({ conversationId, workspaceId }) => {
        const page = await queryClient.ensureQueryData(
          messagesQuery(workspaceId, conversationId)
        );
        const latest = page.messages.at(-1);
        if (latest !== undefined) {
          await markRead({
            conversationId,
            messageId: latest.id,
            unread: false,
          });
        }
      }
    )
  );
  return (ref: ConversationRef) => mutation.mutate(ref);
}
