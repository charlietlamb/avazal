import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  decideSuggestionMutation,
  peopleKeys,
} from "@/ledger/queries/people-queries";

export function useDecideSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    ...decideSuggestionMutation(),
    onError: () =>
      toast.error({ id: "people-decide", title: "Couldn’t save that" }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
  });
}
