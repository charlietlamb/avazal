import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { ChainGroup } from "@/ledger/features/chains/chain-group";
import { ChainListFrame } from "@/ledger/features/chains/chain-list-frame";
import { CHAIN_PLACEHOLDERS } from "@/ledger/features/chains/chain-placeholders";

export function ChainListSkeleton() {
  return (
    <SkeletonScope>
      <div aria-label="Loading chains" className="contents" role="status">
        <ChainListFrame>
          <ChainGroup chains={CHAIN_PLACEHOLDERS} title="Open" />
        </ChainListFrame>
      </div>
    </SkeletonScope>
  );
}
