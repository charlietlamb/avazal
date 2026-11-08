import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { type UseQueryResult, useQueries } from "@tanstack/react-query";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { inboxQuery } from "@/mail/data/mail-queries";
import { LISTED_VIEWS } from "@/mail/state/mail-view";

export const useListedViews = <T>(
  combine: (results: readonly UseQueryResult<InboxPage>[]) => T
) => {
  const wanted = useCommandMenuWanted();
  return useQueries({
    queries: LISTED_VIEWS.map((view) => ({
      ...inboxQuery(view),
      enabled: wanted,
    })),
    combine,
  });
};
