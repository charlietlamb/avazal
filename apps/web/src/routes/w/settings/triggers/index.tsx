import { createFileRoute } from "@tanstack/react-router";
import { credentialsQuery } from "@/agents/agents-queries";
import { TriggersSection } from "@/components/triggers/triggers-section";
import { queryClient } from "@/query-client";
import { validateTriggersSearch } from "@/triggers/trigger-search";
import { prefetchTriggers } from "@/triggers/triggers-queries";
import { workspaceTriggers } from "@/triggers/workspace-triggers";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const Route = createFileRoute("/w/settings/triggers/")({
  validateSearch: validateTriggersSearch,
  loader: ({ context }) => {
    if (context.session !== "signedIn") {
      return;
    }
    const features = queryClient.getQueryData(workspaceFeaturesQuery.queryKey);
    if (features) {
      return features.triggers ? prefetchWorkspaceTriggers() : undefined;
    }
    queryClient
      .ensureQueryData(workspaceFeaturesQuery)
      .then((loaded) =>
        loaded.triggers ? prefetchWorkspaceTriggers() : undefined
      )
      .catch(() => undefined);
  },
  component: TriggersRoute,
});

function prefetchWorkspaceTriggers() {
  return Promise.all([
    prefetchTriggers(queryClient, workspaceTriggers),
    queryClient.ensureQueryData(credentialsQuery()),
  ]).catch(() => undefined);
}

function TriggersRoute() {
  return <TriggersSection search={Route.useSearch()} />;
}
