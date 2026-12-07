import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { Ref } from "react";
import { ListEndError } from "@/ledger/components/list-end/list-end-error";
import { CHAIN_PLACEHOLDERS } from "@/ledger/features/chains/chain-placeholders";
import { ChainRow } from "@/ledger/features/chains/chain-row";
import type { ChainPagesEnd } from "@/ledger/features/chains/use-chain-pages";

const LOADING_ROWS = CHAIN_PLACEHOLDERS.slice(0, 3);

export function ChainListEnd({
  end,
  onRetry,
  watch,
}: {
  readonly end: ChainPagesEnd;
  readonly onRetry: () => void;
  readonly watch: Ref<HTMLDivElement>;
}) {
  if (end === "error") {
    return <ListEndError label="Couldn't load more chains" onRetry={onRetry} />;
  }
  if (end === "done") {
    return null;
  }
  return (
    <SkeletonScope>
      <div aria-label="Loading more chains" ref={watch} role="status">
        {LOADING_ROWS.map((chain) => (
          <ChainRow chain={chain} key={chain.id} />
        ))}
      </div>
    </SkeletonScope>
  );
}
