import { createFileRoute } from "@tanstack/react-router";
import { TriggersGate } from "@/components/triggers/triggers-gate";
import { queryClient } from "@/query-client";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const Route = createFileRoute("/_authed/settings/triggers")({
  loader: ({ context }) => {
    if (context.session === "signedIn") {
      queryClient
        .ensureQueryData(workspaceFeaturesQuery)
        .catch(() => undefined);
    }
  },
  component: TriggersGate,
});
