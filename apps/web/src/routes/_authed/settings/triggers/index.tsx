import { createFileRoute } from "@tanstack/react-router";
import { TriggersSection } from "@/components/triggers/triggers-section";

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
  component: TriggersRoute,
});

function TriggersRoute() {
  const { describe } = Route.useSearch();
  return <TriggersSection describe={describe} />;
}
