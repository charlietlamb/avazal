import type { ConversationId } from "@avazal/schema/chat-ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import { showChatNotice } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";

export const useJoinChannel = () => {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const { workspaceId } = useChatDirectory();
  const service = useServiceName();
  return useMutation({
    mutationFn: (conversationId: ConversationId) =>
      backend.actOnConversation(conversationId, "join"),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: chatKeys.workspace(workspaceId) }),
    onError: (error, conversationId) =>
      showChatNotice(
        `join:${conversationId}`,
        "Couldn't join",
        failureReason(error, service)
      ),
  });
};
