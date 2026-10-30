import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/chat-queries";
import { disconnectChatAccount, setChatHistory } from "@/chat/workspace-api";

export function useWorkspaceActions() {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: workspacesQuery.queryKey });
  const disconnect = useMutation({
    mutationFn: disconnectChatAccount,
    onSuccess: refresh,
  });
  const history = useMutation({
    mutationFn: setChatHistory,
    onMutate: ({ workspaceId, historyDays }) =>
      queryClient.setQueryData<readonly WorkspaceConnection[]>(
        workspacesQuery.queryKey,
        (connections) =>
          connections?.map((connection) =>
            connection.workspace.id === workspaceId
              ? {
                  ...connection,
                  workspace: { ...connection.workspace, historyDays },
                }
              : connection
          )
      ),
    onSettled: refresh,
  });
  return {
    disconnect: disconnect.mutate,
    disconnecting: disconnect.isPending,
    setHistory: history.mutate,
  };
}
