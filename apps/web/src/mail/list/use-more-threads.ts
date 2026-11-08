import { useQuery, useQueryClient } from "@tanstack/react-query";
import { inboxQuery } from "@/mail/data/mail-queries";
import {
  growInboxLimit,
  inboxLimit,
  mayHaveMore,
} from "@/mail/inbox/inbox-limits";
import { useMailRoute } from "@/mail/state/mail-route";

export function useMoreThreads(loaded: number) {
  const { view } = useMailRoute();
  const queryClient = useQueryClient();
  const query = inboxQuery(view);
  const fetching = useQuery({ ...query, enabled: false }).isFetching;
  return {
    loading: fetching && loaded < inboxLimit(view),
    load: () => {
      if (fetching || !mayHaveMore(view, loaded)) {
        return;
      }
      growInboxLimit(view);
      queryClient.refetchQueries({ queryKey: query.queryKey, exact: true });
    },
  };
}
