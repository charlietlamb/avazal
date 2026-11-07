import type { MemberProfile } from "@avazal/schema/chat/api/read";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { profileQuery } from "@/chat/directory-queries";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";
import {
  type ChatFailureReport,
  showChatFailure,
} from "@/components/chat/chat-toasts";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const useMyProfile = () => {
  const backend = useDirectoryBackend();
  const { me, workspaceId } = useChatDirectory();
  return useQuery(profileQuery(backend, workspaceId, me));
};

export const useMeMutation = <Input>(
  run: (input: Input) => Promise<MemberProfile>,
  failure: string,
  report: ChatFailureReport
) => {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const service = useServiceName();
  const { me, workspaceId } = useChatDirectory();
  return useMutation({
    meta: INLINE_ERRORS,
    mutationFn: run,
    retry: false,
    onSuccess: (profile) => {
      client.setQueryData(
        profileQuery(backend, workspaceId, me).queryKey,
        profile
      );
      client
        .invalidateQueries({
          queryKey: chatKeys.directory(workspaceId),
        })
        .catch(() => undefined);
      client
        .invalidateQueries({
          queryKey: chatKeys.sidebar(workspaceId),
        })
        .catch(() => undefined);
    },
    onError: (error) => {
      if (report === "toast") {
        showChatFailure(
          `me:${failure}`,
          failure,
          failureReason(error, service)
        );
      }
    },
  });
};
