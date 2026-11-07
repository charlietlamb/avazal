import type { ExternalId } from "@avazal/schema/chat/ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { chatKeys } from "@/chat/chat-keys";
import { patchChatSearch } from "@/chat/chat-search-patches";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";
import {
  type ChatFailureReport,
  showChatFailure,
} from "@/components/chat/chat-toasts";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const useOpenDirectMessage = (report: ChatFailureReport) => {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const navigate = useNavigate();
  const service = useServiceName();
  const { workspaceId } = useChatDirectory();
  return useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (memberIds: readonly ExternalId[]) => {
      if (workspaceId === null) {
        throw new Error("No chat workspace");
      }
      return backend.openDirectMessage(workspaceId, memberIds);
    },
    onSuccess: (conversation) => {
      client
        .invalidateQueries({
          queryKey: chatKeys.sidebar(workspaceId),
        })
        .catch(() => undefined);
      navigate({
        to: ".",
        search: (prev) => ({
          ...patchChatSearch({
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          })(prev),
          profile: undefined,
        }),
      }).catch(() => undefined);
    },
    onError: (error) => {
      if (report === "toast") {
        showChatFailure(
          "open-dm",
          "Couldn't open the conversation",
          failureReason(error, service)
        );
      }
    },
  });
};
