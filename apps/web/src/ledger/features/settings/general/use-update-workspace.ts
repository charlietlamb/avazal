import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  sessionOptions,
  updateWorkspaceMutation,
  workspaceOptions,
} from "@/ledger/queries/settings-queries";

export const useUpdateWorkspace = () => {
  const queryClient = useQueryClient();
  return useMutation({
    ...updateWorkspaceMutation(),
    onSuccess: (workspace) => {
      queryClient.setQueryData(workspaceOptions().queryKey, workspace);
      return queryClient.invalidateQueries({
        queryKey: sessionOptions().queryKey,
      });
    },
  });
};
