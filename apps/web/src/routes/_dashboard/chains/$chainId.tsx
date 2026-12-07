import { createFileRoute } from "@tanstack/react-router";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { DashboardRouteError } from "@/ledger/components/shell/dashboard-route-error";
import { ChainPage } from "@/ledger/features/chains/chain-page";
import { ChainPageSkeleton } from "@/ledger/features/chains/chain-page-skeleton";
import { validateEventSearch } from "@/ledger/features/event/event-search";
import { chainOptions } from "@/ledger/queries/chain-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/chains/$chainId")({
  validateSearch: validateEventSearch,
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(chainOptions(params.chainId)),
  errorComponent: (props) => (
    <DashboardRouteError
      {...props}
      glyph={chainsGlyph}
      noun="chain"
      section="Chains"
    />
  ),
  pendingComponent: ChainPageSkeleton,
  component: ChainRoute,
});

function ChainRoute() {
  const { chainId } = Route.useParams();
  return <ChainPage chainId={chainId} />;
}
