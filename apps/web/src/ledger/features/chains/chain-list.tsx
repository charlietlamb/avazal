import { ChainGroup } from "@/ledger/features/chains/chain-group";
import { ChainListEnd } from "@/ledger/features/chains/chain-list-end";
import { ChainListFrame } from "@/ledger/features/chains/chain-list-frame";
import { ChainsEmpty } from "@/ledger/features/chains/chains-empty";
import { groupChains } from "@/ledger/features/chains/filter-chains";
import { useChainPages } from "@/ledger/features/chains/use-chain-pages";

export function ChainList() {
  const { chains, end, watch, retry } = useChainPages();
  const groups = groupChains(chains).filter((group) => group.chains.length > 0);
  if (groups.length === 0 && end === "done") {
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
      <ChainListEnd end={end} onRetry={retry} watch={watch} />
    </ChainListFrame>
  );
}
