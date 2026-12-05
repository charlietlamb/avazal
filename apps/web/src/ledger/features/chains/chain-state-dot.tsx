import { cn } from "@avazal/ui/lib/utils";
import type { ChainState } from "@/ledger/api/contract/chain";
import { STATE_DOT } from "@/ledger/features/chains/chain-states";

export function ChainStateDot({ state }: { readonly state: ChainState }) {
  return (
    <div className={cn("size-1.5 shrink-0 rounded-[3px]", STATE_DOT[state])} />
  );
}
