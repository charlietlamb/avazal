import { createFileRoute } from "@tanstack/react-router";
import { ChainPage } from "@/features/chains/chain-page";
import { chainOptions } from "@/queries/chain-queries";

export const Route = createFileRoute("/_app/chains/$chainId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(chainOptions(params.chainId)),
  component: ChainRoute,
});

function ChainRoute() {
  const { chainId } = Route.useParams();
  return <ChainPage chainId={chainId} />;
}
