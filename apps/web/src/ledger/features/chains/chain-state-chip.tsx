import { Badge } from "@avazal/ui/components/badge/badge";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { chainStateView } from "@/ledger/features/chains/chain-state-view";

export function ChainStateChip({ chain }: { readonly chain: ChainSummary }) {
  const { icon, label } = chainStateView(chain);
  return (
    <Badge
      className="gap-1.25 pl-1 text-ink-secondary"
      size="md"
      variant="chip"
    >
      <StateIcon state={icon} />
      <span>{label}</span>
    </Badge>
  );
}
