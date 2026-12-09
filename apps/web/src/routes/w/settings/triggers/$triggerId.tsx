import { createFileRoute } from "@tanstack/react-router";
import { EditTriggerPage } from "@/components/triggers/editor/edit-trigger-page";
import { validateEditTriggerSearch } from "@/triggers/trigger-search";

export const Route = createFileRoute("/w/settings/triggers/$triggerId")({
  validateSearch: validateEditTriggerSearch,
  component: EditTriggerRoute,
});

function EditTriggerRoute() {
  return (
    <EditTriggerPage
      id={Route.useParams().triggerId}
      search={Route.useSearch()}
    />
  );
}
