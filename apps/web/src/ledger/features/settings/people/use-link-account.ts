import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  linkAccountMutation,
  peopleKeys,
} from "@/ledger/queries/people-queries";

export function useLinkAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    ...linkAccountMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
  });
}
