import { createFileRoute } from "@tanstack/react-router";
import { GeneralPage } from "@/ledger/features/settings/general/general-page";
import { workspaceOptions } from "@/ledger/queries/settings-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/general")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(workspaceOptions()),
  component: GeneralPage,
});
