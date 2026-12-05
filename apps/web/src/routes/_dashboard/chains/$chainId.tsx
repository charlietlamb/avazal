import { createFileRoute } from "@tanstack/react-router";
import { ChainPage } from "@/ledger/features/chains/chain-page";
import { chainOptions } from "@/ledger/queries/chain-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/chains/$chainId")({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(chainOptions(params.chainId)),
  component: ChainRoute,
});

function ChainRoute() {
  const { chainId } = Route.useParams();
  return <ChainPage chainId={chainId} />;
}
