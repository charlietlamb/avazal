import type { ChainState } from "@/ledger/api/contract/chain";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { iconOf } from "@/ledger/features/chains/chain-tone";

export function ChainStateIcon({ state }: { readonly state: ChainState }) {
  return <StateIcon state={iconOf(state)} />;
}
