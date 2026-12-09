import { createFileRoute, redirect } from "@tanstack/react-router";
import { TriggersSection } from "@/components/triggers/triggers-section";
import { queryClient } from "@/query-client";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { validateLedgerTriggersSearch } from "@/triggers/trigger-search";
import { prefetchTriggers } from "@/triggers/triggers-queries";

export const Route = createFileRoute("/_dashboard/triggers/")({
  validateSearch: validateLedgerTriggersSearch,
  beforeLoad: ({ location }) => {
    const params = new URLSearchParams(location.searchStr);
    if (params.get("view") === "runs") {
      throw redirect({ href: "/triggers", replace: true });
    }
  },
  loader: ({ context }) =>
    context.session === "signedIn" &&
    prefetchTriggers(queryClient, ledgerTriggers),
  component: LedgerTriggersList,
});

function LedgerTriggersList() {
  return <TriggersSection search={Route.useSearch()} />;
}
