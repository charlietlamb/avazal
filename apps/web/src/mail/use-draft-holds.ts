import type { HoldExpiry } from "@avazal/schema/holds";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { anyHeld, holdStates } from "@/mail/draft-holds";
import { placeDraftHolds } from "@/mail/holds-api";
import { draftHoldsQuery } from "@/mail/mail-queries";

export function useDraftHolds(draftId: string) {
  const queryClient = useQueryClient();
  const query = draftHoldsQuery(draftId);
  const holds = useQuery(query).data ?? [];
  const place = useMutation({
    mutationFn: (expiry: HoldExpiry) => placeDraftHolds(draftId, expiry),
    onSuccess: (placed) => queryClient.setQueryData(query.queryKey, placed),
  });
  return {
    states: holdStates(holds),
    held: anyHeld(holds),
    place: (expiry: HoldExpiry) => place.mutate(expiry),
    placing: place.isPending,
  };
}
