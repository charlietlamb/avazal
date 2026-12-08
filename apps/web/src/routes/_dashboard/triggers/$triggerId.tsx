import { createFileRoute } from "@tanstack/react-router";
import { TriggerDetail } from "@/components/triggers/detail/trigger-detail";
import { queryClient } from "@/query-client";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { prefetchTriggers } from "@/triggers/triggers-queries";

export const Route = createFileRoute("/_dashboard/triggers/$triggerId")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    prefetchTriggers(queryClient, ledgerTriggers),
  component: LedgerTrigger,
});

function LedgerTrigger() {
  return <TriggerDetail id={Route.useParams().triggerId} />;
}
