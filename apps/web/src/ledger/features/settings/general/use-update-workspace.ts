import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import type { WorkspaceView } from "@/ledger/api/contract/workspace";
import {
  sessionOptions,
  updateWorkspaceMutation,
  workspaceOptions,
} from "@/ledger/queries/settings-queries";

export const useUpdateWorkspace = (workspace: WorkspaceView) => {
  const account = useAccount();
  const queryClient = useQueryClient();
  return useMutation({
    ...updateWorkspaceMutation(account, workspace),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: workspaceOptions(account).queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: sessionOptions().queryKey }),
      ]),
  });
};
