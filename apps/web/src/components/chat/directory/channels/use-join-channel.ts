import type { ConversationId } from "@avazal/schema/chat/ids";
import { useMutation } from "@tanstack/react-query";
import { useChannelRefresh } from "@/chat/channels/use-channel-actions";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import {
  type ChatFailureReport,
  showChatFailure,
} from "@/components/chat/feedback/chat-toasts";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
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
