import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { growInboxLimit, inboxLimit, mayHaveMore } from "@/mail/inbox-limits";
import { inboxQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/mail-route";

export function useMoreThreads(loaded: number) {
  const { view } = useMailRoute();
  const queryClient = useQueryClient();
  const queryKey = inboxQuery(view).queryKey;
  const fetching = useIsFetching({ queryKey, exact: true }) > 0;
  return {
    loading: fetching && loaded < inboxLimit(view),
    load: () => {
      if (fetching || !mayHaveMore(view, loaded)) {
        return;
      }
      growInboxLimit(view);
      queryClient.refetchQueries({ queryKey, exact: true });
    },
  };
}
