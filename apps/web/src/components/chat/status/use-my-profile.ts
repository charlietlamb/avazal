import type { MemberProfile } from "@avazal/schema/chat/api/read";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { chatKeys } from "@/chat/data/chat-keys";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { profileQuery } from "@/chat/directory/directory-queries";
import type { ChatFailureReport } from "@/components/chat/feedback/chat-toasts";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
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
        toast.error({
          id: `me:${failure}`,
          title: failure,
          detail: failureReason(error, service),
        });
      }
    },
  });
};
