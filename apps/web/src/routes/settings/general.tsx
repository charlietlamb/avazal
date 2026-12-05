import { createFileRoute } from "@tanstack/react-router";
import { GeneralPage } from "@/ledger/features/settings/general/general-page";
import { workspaceOptions } from "@/ledger/queries/settings-queries";
import { account } from "@/lib/ledger-account/account";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/general")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(workspaceOptions(account)),
  component: GeneralPage,
});
