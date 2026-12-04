import { useSuspenseQuery } from "@tanstack/react-query";
import { ChainGroup } from "@/features/chains/chain-group";
import { filterChains, groupChains } from "@/features/chains/filter-chains";
import { useChainsSearch } from "@/features/chains/use-chains-search";
import { chainsOptions } from "@/queries/chain-queries";

export function ChainList() {
  const { data } = useSuspenseQuery(chainsOptions());
  const { search } = useChainsSearch();
  const groups = groupChains(filterChains(data.items, search)).filter(
    (group) => group.chains.length > 0
  );
  return (
    <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-6 pt-1">
      {groups.map((group) => (
        <ChainGroup
          chains={group.chains}
          key={group.title}
          title={group.title}
        />
      ))}
    </div>
  );
}
