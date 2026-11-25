import { createFileRoute } from "@tanstack/react-router";
import { HistorySection } from "@/components/triggers/history/history-section";

interface HistorySearch {
  readonly trigger?: string;
}

export const Route = createFileRoute("/_authed/settings/triggers/history")({
  validateSearch: (search: Record<string, unknown>): HistorySearch => ({
    trigger: typeof search.trigger === "string" ? search.trigger : undefined,
  }),
  component: HistoryRoute,
});

function HistoryRoute() {
  const { trigger } = Route.useSearch();
  return <HistorySection key={trigger} triggerId={trigger} />;
}
