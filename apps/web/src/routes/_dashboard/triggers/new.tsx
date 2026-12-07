import { createFileRoute } from "@tanstack/react-router";
import { NewTriggerPage } from "@/components/triggers/editor/new-trigger-page";
import { validateNewTriggerSearch } from "@/triggers/trigger-search";

export const Route = createFileRoute("/_dashboard/triggers/new")({
  validateSearch: validateNewTriggerSearch,
  component: LedgerNewTrigger,
});

function LedgerNewTrigger() {
  return <NewTriggerPage search={Route.useSearch()} />;
}
