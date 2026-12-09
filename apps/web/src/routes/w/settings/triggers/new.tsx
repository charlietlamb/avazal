import { createFileRoute } from "@tanstack/react-router";
import { NewTriggerPage } from "@/components/triggers/editor/new-trigger-page";
import { validateNewTriggerSearch } from "@/triggers/trigger-search";

export const Route = createFileRoute("/w/settings/triggers/new")({
  validateSearch: validateNewTriggerSearch,
  component: NewTriggerRoute,
});

function NewTriggerRoute() {
  return <NewTriggerPage search={Route.useSearch()} />;
}
