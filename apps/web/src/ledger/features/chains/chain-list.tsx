import { useSuspenseQuery } from "@tanstack/react-query";
import { ChainGroup } from "@/ledger/features/chains/chain-group";
import { ChainListFrame } from "@/ledger/features/chains/chain-list-frame";
import { ChainsEmpty } from "@/ledger/features/chains/chains-empty";
import {
  filterChains,
  groupChains,
  toChainsFilter,
} from "@/ledger/features/chains/filter-chains";
import { useChainsSearch } from "@/ledger/features/chains/use-chains-search";
import { chainsOptions } from "@/ledger/queries/chain-queries";

export function ChainList() {
  const { search } = useChainsSearch();
  const { data } = useSuspenseQuery(chainsOptions(toChainsFilter(search)));
  const groups = groupChains(filterChains(data.items, search)).filter(
    (group) => group.chains.length > 0
  );
  if (groups.length === 0) {
    return <ChainsEmpty />;
  }
  return (
    <ChainListFrame>
      {groups.map((group) => (
        <ChainGroup
          chains={group.chains}
          key={group.title}
          title={group.title}
        />
      ))}
    </ChainListFrame>
  );
}
