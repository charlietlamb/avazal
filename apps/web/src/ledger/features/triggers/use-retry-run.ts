import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  retryRunMutation,
  triggerKeys,
} from "@/ledger/queries/trigger-queries";

export function useRetryRun() {
  const queryClient = useQueryClient();
  return useMutation({
    ...retryRunMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: triggerKeys.all }),
  });
}
