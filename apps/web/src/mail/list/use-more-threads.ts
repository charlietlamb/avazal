import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { inboxQuery } from "@/mail/data/mail-queries";
import { growInboxLimit, mayHaveMore } from "@/mail/inbox/inbox-limits";
import { useMailRoute } from "@/mail/state/mail-route";

export function useMoreThreads(loaded: number) {
  const { view } = useMailRoute();
  const queryClient = useQueryClient();
  const query = inboxQuery(view);
  const fetching = useQuery({ ...query, enabled: false }).isFetching;
  const [growing, setGrowing] = useState(false);
  return {
    loading: growing,
    load: () => {
      if (fetching || growing || !mayHaveMore(view, loaded)) {
        return;
      }
      growInboxLimit(view);
      setGrowing(true);
      queryClient
        .refetchQueries({ queryKey: query.queryKey, exact: true })
        .finally(() => setGrowing(false));
    },
  };
}
