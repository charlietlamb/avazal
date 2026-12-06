import type { ChainState } from "@/ledger/api/contract/chain";
import { ChainStateDot } from "@/ledger/features/chains/chain-state-dot";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";

export function ChainStateChip({ state }: { readonly state: ChainState }) {
  return (
    <div className="flex h-5 shrink-0 items-center gap-1.5 rounded-md bg-chip px-1.5">
      <ChainStateDot state={state} />
      <div className="font-medium text-ink-secondary text-xs/4">
        {STATE_LABEL[state]}
      </div>
    </div>
  );
}
