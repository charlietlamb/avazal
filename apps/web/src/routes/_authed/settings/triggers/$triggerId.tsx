import { createFileRoute } from "@tanstack/react-router";
import { EditTriggerPage } from "@/components/triggers/editor/edit-trigger-page";

interface EditTriggerSearch {
  readonly detailed?: true;
}

export const Route = createFileRoute("/_authed/settings/triggers/$triggerId")({
  validateSearch: (search: Record<string, unknown>): EditTriggerSearch =>
    search.detailed === true || search.detailed === "true"
      ? { detailed: true }
      : {},
  component: EditTriggerRoute,
});

function EditTriggerRoute() {
  return (
    <EditTriggerPage
      detailed={Route.useSearch().detailed === true}
      id={Route.useParams().triggerId}
    />
  );
}
