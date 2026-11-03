import { useQuery, useQueryClient } from "@tanstack/react-query";
import { growInboxLimit, inboxLimit, mayHaveMore } from "@/mail/inbox-limits";
import { inboxQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/mail-route";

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
