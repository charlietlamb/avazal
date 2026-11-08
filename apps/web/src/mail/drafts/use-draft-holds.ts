import type { HoldExpiry } from "@avazal/schema/calendar/holds";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { placeDraftHolds } from "@/mail/api/holds-api";
import { draftHoldsQuery } from "@/mail/data/mail-queries";
import { allHeld, holdStates } from "@/mail/drafts/draft-holds";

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
    held: allHeld(holds),
    place: (expiry: HoldExpiry) => place.mutate(expiry),
    placing: place.isPending,
  };
}
