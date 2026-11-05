import type { ConversationId } from "@avazal/schema/chat-ids";
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useChannelRefresh } from "@/chat/use-channel-actions";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";
import {
  type ChatFailureReport,
  showChatFailure,
} from "@/components/chat/chat-toasts";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const useJoinChannel = (report: ChatFailureReport) => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  const refresh = useChannelRefresh(workspaceId);
  const service = useServiceName();
  return useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (conversationId: ConversationId) =>
      backend.actOnConversation(conversationId, "join"),
    onSuccess: () => refresh("join"),
    onError: (error, conversationId) => {
      if (report === "toast") {
        showChatFailure(
          `join:${conversationId}`,
          "Couldn't join",
          failureReason(error, service)
        );
      }
    },
  });
};
