import { createFileRoute } from "@tanstack/react-router";
import { TriggersPage } from "@/ledger/features/triggers/triggers-page";
import { validateTriggersSearch } from "@/ledger/features/triggers/triggers-search";
import {
  runsOptions,
  triggerEventsOptions,
  triggersOptions,
} from "@/ledger/queries/trigger-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/triggers/")({
  validateSearch: validateTriggersSearch,
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(triggersOptions()),
      queryClient.ensureQueryData(runsOptions()),
      queryClient.ensureQueryData(triggerEventsOptions()),
    ]),
  component: TriggersPage,
});
