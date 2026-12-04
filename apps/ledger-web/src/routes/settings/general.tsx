import { createFileRoute } from "@tanstack/react-router";
import { GeneralPage } from "@/features/settings/general/general-page";
import { workspaceOptions } from "@/queries/settings-queries";

export const Route = createFileRoute("/settings/general")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(workspaceOptions()),
  component: GeneralPage,
});
