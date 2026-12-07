import type { ChainSummary } from "@/ledger/api/contract/chain";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { ChainStateChip } from "@/ledger/features/chains/chain-state-chip";

export function ChainHeading({ chain }: { readonly chain: ChainSummary }) {
  const anchor = anchorKind(chain.key, chain.sources);
  return (
    <>
      <div className="flex items-center gap-2">
        {anchor ? <SourceIcon kind={anchor} size={14} /> : null}
        <div className="font-medium text-ink-muted text-label/4.5">
          {chain.key}
        </div>
        <ChainStateChip state={chain.state} />
      </div>
      <h2 className="wrap-anywhere mt-2.5 min-w-0 font-semibold text-heading/7.5 text-ink tracking-heading">
        {chain.title}
      </h2>
    </>
  );
}
