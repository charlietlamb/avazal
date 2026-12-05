import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  removeSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function useRemoveSource(onRemoved?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    ...removeSourceMutation(),
    onSuccess: async ({ id }) => {
      onRemoved?.();
      queryClient.removeQueries({ queryKey: sourceKeys.detail(id) });
      queryClient.removeQueries({ queryKey: sourceKeys.deliveries(id) });
      await queryClient.invalidateQueries({ queryKey: sourceKeys.list() });
    },
  });
}
