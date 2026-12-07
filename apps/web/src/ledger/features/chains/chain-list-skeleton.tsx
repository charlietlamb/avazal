import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { ChainGroup } from "@/ledger/features/chains/chain-group";
import { ChainListFrame } from "@/ledger/features/chains/chain-list-frame";
import { CHAIN_PLACEHOLDERS } from "@/ledger/features/chains/chain-placeholders";

export function ChainListSkeleton() {
  return (
    <SkeletonScope label="Loading chains">
      <ChainListFrame>
        <ChainGroup chains={CHAIN_PLACEHOLDERS} title="Open" />
      </ChainListFrame>
    </SkeletonScope>
  );
}
