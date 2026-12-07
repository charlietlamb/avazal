import { createFileRoute } from "@tanstack/react-router";
import { EditTriggerPage } from "@/components/triggers/editor/edit-trigger-page";
import { queryClient } from "@/query-client";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { validateEditTriggerSearch } from "@/triggers/trigger-search";
import { prefetchTriggers } from "@/triggers/triggers-queries";

export const Route = createFileRoute("/_dashboard/triggers/$triggerId")({
  validateSearch: validateEditTriggerSearch,
  loader: ({ context }) =>
    context.session === "signedIn" &&
    prefetchTriggers(queryClient, ledgerTriggers),
  component: LedgerEditTrigger,
});

function LedgerEditTrigger() {
  return (
    <EditTriggerPage
      id={Route.useParams().triggerId}
      search={Route.useSearch()}
    />
  );
}
