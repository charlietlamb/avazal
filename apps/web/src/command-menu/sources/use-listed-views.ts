import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { type UseQueryResult, useQueries } from "@tanstack/react-query";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { inboxQuery } from "@/mail/data/mail-queries";
import { LISTED_VIEWS } from "@/mail/state/mail-view";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export const useListedViews = <T>(
  combine: (results: readonly UseQueryResult<InboxPage>[]) => T
) => {
  const wanted = useCommandMenuWanted();
  const { gmail } = useWorkspaceFeatures();
  return useQueries({
    queries: LISTED_VIEWS.map((view) => ({
      ...inboxQuery(view),
      enabled: wanted && gmail,
    })),
    combine,
  });
};
