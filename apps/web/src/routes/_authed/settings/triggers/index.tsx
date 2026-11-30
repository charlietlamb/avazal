import { createFileRoute } from "@tanstack/react-router";
import { credentialsQuery } from "@/agents/agents-queries";
import { TriggersSection } from "@/components/triggers/triggers-section";
import { queryClient } from "@/query-client";
import { triggersQuery } from "@/triggers/triggers-queries";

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
  loader: ({ context }) =>
    context.session === "signedIn"
      ? Promise.all([
          queryClient.ensureQueryData(triggersQuery()),
          queryClient.ensureQueryData(credentialsQuery()),
        ]).catch(() => undefined)
      : undefined,
  component: TriggersRoute,
});

function TriggersRoute() {
  const { describe } = Route.useSearch();
  return <TriggersSection describe={describe} />;
}
