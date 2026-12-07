import type { Ref } from "react";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { ChainKey } from "@/ledger/features/chains/chain-key";
import { chainOrigin } from "@/ledger/features/chains/chain-origin";
import { ChainStateChip } from "@/ledger/features/chains/chain-state-chip";

export function ChainHeading({
  chain,
  titleRef,
}: {
  readonly chain: ChainSummary;
  readonly titleRef?: Ref<HTMLHeadingElement>;
}) {
  const anchor = anchorKind(chain.key, chain.sources);
  return (
    <>
      <div className="flex items-center gap-2">
        {anchor ? <SourceIcon kind={anchor} size={14} /> : null}
        <ChainKey origin={chainOrigin(chain)}>{chain.key}</ChainKey>
        <ChainStateChip state={chain.state} />
      </div>
      <h2
        className="wrap-anywhere mt-2.5 min-w-0 font-semibold text-heading/7.5 text-ink tracking-heading max-md:text-page/7"
        ref={titleRef}
      >
        {chain.title}
      </h2>
    </>
  );
}
