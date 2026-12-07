import { Badge } from "@avazal/ui/components/badge/badge";
import type { ChainState } from "@/ledger/api/contract/chain";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";

export function ChainStateChip({ state }: { readonly state: ChainState }) {
  return (
    <Badge
      className="gap-1.25 pl-1 text-ink-secondary"
      size="md"
      variant="chip"
    >
      <ChainStateIcon state={state} />
      <span>{STATE_LABEL[state]}</span>
    </Badge>
  );
}
