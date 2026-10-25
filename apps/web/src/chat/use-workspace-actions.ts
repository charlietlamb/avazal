import { useMutation, useQueryClient } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/chat-queries";
import { disconnectChatAccount } from "@/chat/workspace-api";

export function useWorkspaceActions() {
  const queryClient = useQueryClient();
  const disconnect = useMutation({
    mutationFn: disconnectChatAccount,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workspacesQuery.queryKey }),
  });
  return {
    disconnect: disconnect.mutate,
    disconnecting: disconnect.isPending,
  };
}
