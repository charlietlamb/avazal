import { createFileRoute } from "@tanstack/react-router";
import { TriggersGate } from "@/components/triggers/triggers-gate";
import { queryClient } from "@/query-client";
import { TriggersBackendContext } from "@/triggers/triggers-backend";
import { workspaceTriggers } from "@/triggers/workspace-triggers";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const Route = createFileRoute("/w/settings/triggers")({
  loader: ({ context }) => {
    if (context.session === "signedIn") {
      queryClient
        .ensureQueryData(workspaceFeaturesQuery)
        .catch(() => undefined);
    }
  },
  component: WorkspaceTriggersRoute,
});

function WorkspaceTriggersRoute() {
  return (
    <TriggersBackendContext value={workspaceTriggers}>
      <TriggersGate />
    </TriggersBackendContext>
  );
}
