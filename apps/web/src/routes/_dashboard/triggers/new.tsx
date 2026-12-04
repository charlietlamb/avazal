import { createFileRoute } from "@tanstack/react-router";
import { NewTriggerPage } from "@/ledger/features/triggers/new-trigger-page";
import { triggerEventsOptions } from "@/ledger/queries/trigger-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/triggers/new")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(triggerEventsOptions()),
  component: NewTriggerPage,
});
