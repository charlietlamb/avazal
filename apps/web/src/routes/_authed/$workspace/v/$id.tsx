import { createFileRoute } from "@tanstack/react-router";
import { ViewablePage } from "@/viewables/viewable-page";

export const Route = createFileRoute("/_authed/$workspace/v/$id")({
  ssr: false,
  component: ViewableRoute,
});

function ViewableRoute() {
  const { id, workspace } = Route.useParams();
  return <ViewablePage id={id} workspace={workspace} />;
}
