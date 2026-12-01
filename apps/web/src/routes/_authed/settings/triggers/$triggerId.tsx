import { createFileRoute } from "@tanstack/react-router";
import { EditTriggerPage } from "@/components/triggers/editor/edit-trigger-page";

interface EditTriggerSearch {
  readonly detailed?: true;
  readonly tab?: "runs";
}

export const Route = createFileRoute("/_authed/settings/triggers/$triggerId")({
  validateSearch: (search: Record<string, unknown>): EditTriggerSearch => ({
    ...(search.detailed === true || search.detailed === "true"
      ? { detailed: true }
      : {}),
    ...(search.tab === "runs" ? { tab: "runs" } : {}),
  }),
  component: EditTriggerRoute,
});

function EditTriggerRoute() {
  const { detailed, tab } = Route.useSearch();
  return (
    <EditTriggerPage
      detailed={detailed === true}
      id={Route.useParams().triggerId}
      tab={tab ?? "trigger"}
    />
  );
}
