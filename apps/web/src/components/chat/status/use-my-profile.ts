import type { MemberProfile } from "@avazal/schema/chat-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { workspaceKey } from "@/chat/chat-queries";
import { showChatFailure } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { profileQuery } from "@/chat/directory-queries";
import { useChatDirectory } from "@/components/chat/chat-context";

export const useMyProfile = () => {
  const backend = useDirectoryBackend();
  const { me, workspaceId } = useChatDirectory();
  return useQuery(profileQuery(backend, workspaceId, me));
};

export const useServiceName = () =>
  useChatDirectory().capabilities?.linkOut?.label ?? "The chat service";

export const useMeMutation = <Input>(
  run: (input: Input) => Promise<MemberProfile>,
  failure: string
) => {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const service = useServiceName();
  const { me, workspaceId } = useChatDirectory();
  return useMutation({
    mutationFn: run,
    retry: false,
    onSuccess: (profile) => {
      client.setQueryData(
        profileQuery(backend, workspaceId, me).queryKey,
        profile
      );
      client
        .invalidateQueries({
          queryKey: [...workspaceKey(workspaceId), "directory"],
        })
        .catch(() => undefined);
      client
        .invalidateQueries({
          queryKey: [...workspaceKey(workspaceId), "sidebar"],
        })
        .catch(() => undefined);
    },
    onError: (error) =>
      showChatFailure(`me:${failure}`, failure, failureReason(error, service)),
  });
};
