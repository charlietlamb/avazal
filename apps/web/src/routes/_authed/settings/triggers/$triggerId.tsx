import { createFileRoute } from "@tanstack/react-router";
import { EditTriggerPage } from "@/components/triggers/editor/edit-trigger-page";

export const Route = createFileRoute("/_authed/settings/triggers/$triggerId")({
  component: EditTriggerRoute,
});

function EditTriggerRoute() {
  return <EditTriggerPage id={Route.useParams().triggerId} />;
}
