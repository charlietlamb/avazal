import { createFileRoute } from "@tanstack/react-router";
import { TriggerPage } from "@/ledger/features/triggers/trigger-page";
import {
  runsOptions,
  triggerEventsOptions,
  triggerOptions,
} from "@/ledger/queries/trigger-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/triggers/$triggerId")({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(triggerOptions(params.triggerId)),
      queryClient.ensureQueryData(runsOptions(params.triggerId)),
      queryClient.ensureQueryData(triggerEventsOptions()),
    ]),
  component: TriggerPage,
});
