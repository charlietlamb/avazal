import { createFileRoute } from "@tanstack/react-router";
import { TriggersSection } from "@/components/triggers/triggers-section";
import { queryClient } from "@/query-client";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { validateTriggersSearch } from "@/triggers/trigger-search";
import { prefetchTriggers } from "@/triggers/triggers-queries";

export const Route = createFileRoute("/_dashboard/triggers/")({
  validateSearch: validateTriggersSearch,
  loader: ({ context }) =>
    context.session === "signedIn" &&
    prefetchTriggers(queryClient, ledgerTriggers),
  component: LedgerTriggersList,
});

function LedgerTriggersList() {
  return <TriggersSection search={Route.useSearch()} />;
}
