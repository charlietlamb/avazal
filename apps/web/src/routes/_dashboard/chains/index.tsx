import { createFileRoute } from "@tanstack/react-router";
import { ChainsPage } from "@/ledger/features/chains/chains-page";
import { validateChainsSearch } from "@/ledger/features/chains/chains-search";
import { toChainsFilter } from "@/ledger/features/chains/filter-chains";
import { chainsOptions } from "@/ledger/queries/chain-queries";
import { membersOptions } from "@/ledger/queries/settings-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/chains/")({
  validateSearch: validateChainsSearch,
  loaderDeps: ({ search }) => toChainsFilter(search),
  loader: ({ context, deps }) => {
    if (context.session !== "signedIn") {
      return;
    }
    queryClient.prefetchQuery(chainsOptions(deps));
    return queryClient.ensureQueryData(membersOptions());
  },
  component: ChainsPage,
});
