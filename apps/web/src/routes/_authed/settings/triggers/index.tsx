import { createFileRoute } from "@tanstack/react-router";
import { credentialsQuery } from "@/agents/agents-queries";
import { TriggersSection } from "@/components/triggers/triggers-section";
import { queryClient } from "@/query-client";
import { triggersQuery } from "@/triggers/triggers-queries";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

interface TriggersSearch {
  readonly describe?: string;
}

export const Route = createFileRoute("/_authed/settings/triggers/")({
  validateSearch: (search: Record<string, unknown>): TriggersSearch => ({
    describe:
      typeof search.describe === "string" && search.describe.trim() !== ""
        ? search.describe
        : undefined,
  }),
  loader: ({ context }) => {
    if (context.session !== "signedIn") {
      return;
    }
    const features = queryClient.getQueryData(workspaceFeaturesQuery.queryKey);
    if (features) {
      return features.triggers ? prefetchTriggers() : undefined;
    }
    queryClient
      .ensureQueryData(workspaceFeaturesQuery)
      .then((loaded) => (loaded.triggers ? prefetchTriggers() : undefined))
      .catch(() => undefined);
  },
  component: TriggersRoute,
});

function prefetchTriggers() {
  return Promise.all([
    queryClient.ensureQueryData(triggersQuery()),
    queryClient.ensureQueryData(credentialsQuery()),
  ]).catch(() => undefined);
}

function TriggersRoute() {
  const { describe } = Route.useSearch();
  return <TriggersSection describe={describe} />;
}
