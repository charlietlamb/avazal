import type { QueryErrorRule } from "@/lib/network/make-query-client";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const featureErrorRule: QueryErrorRule = {
  featureOff: (client) => {
    client
      .invalidateQueries({ queryKey: workspaceFeaturesQuery.queryKey })
      .catch(() => undefined);
    return true;
  },
};
