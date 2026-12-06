import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  dismissSuggestionMutation,
  peopleKeys,
} from "@/ledger/queries/people-queries";

export function useDismissSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    ...dismissSuggestionMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: peopleKeys.identities() }),
  });
}
