import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  disconnectChatAccount,
  setChatHistory,
} from "@/chat/api/workspace-api";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { optimisticMutation } from "@/data/mutate";

export function useWorkspaceActions() {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: workspacesQuery.queryKey });
  const disconnect = useMutation({
    mutationFn: disconnectChatAccount,
    onSuccess: (result) => {
      if (!result.providerAccessRevoked) {
        toast.error({
          id: "chat-disconnect:revoke",
          title: "Couldn't revoke Slack access",
          detail:
            "Remove Avazal in Slack's Manage Apps to finish disconnecting.",
        });
      }
      return refresh();
    },
  });
  const history = useMutation(
    optimisticMutation<Parameters<typeof setChatHistory>[0]>(queryClient, {
      run: setChatHistory,
      scope: () => [workspacesQuery.queryKey],
      patch: ({ workspaceId, historyDays }) =>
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
    })
  );
  return {
    disconnect: disconnect.mutate,
    disconnecting: disconnect.isPending,
    setHistory: history.mutate,
  };
}
