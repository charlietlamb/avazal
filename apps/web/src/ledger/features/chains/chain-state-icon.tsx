import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import type { ChainState } from "@/ledger/api/contract/chain";
import { TONE_ICON, toneOf } from "@/ledger/features/chains/chain-tone";

export function ChainStateIcon({ state }: { readonly state: ChainState }) {
  return <TodoStatusIcon status={TONE_ICON[toneOf(state)]} />;
}
