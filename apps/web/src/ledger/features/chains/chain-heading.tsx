import type { Chain } from "@/ledger/api/contract/chain";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function ChainHeading({ chain }: { readonly chain: Chain }) {
  return (
    <>
      <div className="flex items-center gap-2">
        <SourceIcon kind="linear" size={14} />
        <div className="font-medium text-ink-muted text-label/4.5">
          {chain.key}
        </div>
      </div>
      <h2 className="wrap-anywhere mt-2.5 min-w-0 font-semibold text-heading/7.5 text-ink tracking-heading">
        {chain.title}
      </h2>
    </>
  );
}
