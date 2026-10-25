import type { ConversationId } from "@avazal/schema/chat-ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { workspaceKey } from "@/chat/chat-queries";
import { showChatNotice } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useChatDirectory } from "@/components/chat/chat-context";

export const useJoinChannel = () => {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const { capabilities, workspaceId } = useChatDirectory();
  return useMutation({
    mutationFn: (conversationId: ConversationId) =>
      backend.actOnConversation(conversationId, "join"),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: workspaceKey(workspaceId) }),
    onError: (error, conversationId) =>
      showChatNotice(
        `join:${conversationId}`,
        "Couldn't join",
        failureReason(error, capabilities?.linkOut?.label ?? "The chat service")
      ),
  });
};
