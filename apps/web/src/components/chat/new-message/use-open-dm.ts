import type { ExternalId } from "@avazal/schema/chat-ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { workspaceKey } from "@/chat/chat-queries";
import { showChatNotice } from "@/chat/chat-toasts";
import { patchChatSearch } from "@/chat/chat-view";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useServiceName } from "@/components/chat/status/use-my-profile";

export const useOpenDirectMessage = () => {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const navigate = useNavigate();
  const service = useServiceName();
  const { workspaceId } = useChatDirectory();
  return useMutation({
    mutationFn: (memberIds: readonly ExternalId[]) => {
      if (workspaceId === null) {
        throw new Error("No chat workspace");
      }
      return backend.openDirectMessage(workspaceId, memberIds);
    },
    onSuccess: (conversation) => {
      client
        .invalidateQueries({
          queryKey: [...workspaceKey(workspaceId), "sidebar"],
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
    onError: (error) =>
      showChatNotice(
        "open-dm",
        "Couldn't open the conversation",
        failureReason(error, service)
      ),
  });
};
