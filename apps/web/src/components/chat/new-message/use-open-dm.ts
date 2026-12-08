import type { ExternalId } from "@avazal/schema/chat/ids";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { chatKeys } from "@/chat/data/chat-keys";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { ChatWorkspaceRequired } from "@/chat/workspace/chat-workspace-required";
import type { ChatFailureReport } from "@/components/chat/feedback/chat-toasts";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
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
        throw new ChatWorkspaceRequired("OpenDirectMessage");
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
        toast.error({
          id: "open-dm",
          title: "Couldn't open the conversation",
          detail: failureReason(error, service),
        });
      }
    },
  });
};
