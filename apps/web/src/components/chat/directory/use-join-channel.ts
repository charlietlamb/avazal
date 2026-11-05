import type { ConversationId } from "@avazal/schema/chat-ids";
import { useMutation } from "@tanstack/react-query";
import { showChatNotice } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useChannelRefresh } from "@/chat/use-channel-actions";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";

export const useJoinChannel = () => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  const refresh = useChannelRefresh(workspaceId);
  const service = useServiceName();
  return useMutation({
    mutationFn: (conversationId: ConversationId) =>
      backend.actOnConversation(conversationId, "join"),
    onSuccess: () => refresh("join"),
    onError: (error, conversationId) =>
      showChatNotice(
        `join:${conversationId}`,
        "Couldn't join",
        failureReason(error, service)
      ),
  });
};
