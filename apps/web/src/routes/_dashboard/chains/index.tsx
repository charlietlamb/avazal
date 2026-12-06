import { createFileRoute } from "@tanstack/react-router";
import { ChainsPage } from "@/ledger/features/chains/chains-page";
import { validateChainsSearch } from "@/ledger/features/chains/chains-search";
import { chainsOptions } from "@/ledger/queries/chain-queries";
import { membersOptions } from "@/ledger/queries/settings-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/chains/")({
  validateSearch: validateChainsSearch,
  loader: ({ context }) => {
    if (context.session !== "signedIn") {
      return;
    }
    queryClient.prefetchQuery(chainsOptions());
    return queryClient.ensureQueryData(membersOptions());
  },
  component: ChainsPage,
});
