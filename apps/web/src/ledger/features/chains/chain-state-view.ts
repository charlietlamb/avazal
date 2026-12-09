import type { ChainSummary } from "@/ledger/api/contract/chain";
import { linearIconOf } from "@/ledger/components/state-icon/work-state";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { iconOf } from "@/ledger/features/chains/chain-tone";

export const chainStateView = ({
  state,
  linearState,
}: Pick<ChainSummary, "state" | "linearState">) => ({
  label: linearState?.name ?? STATE_LABEL[state],
  icon: linearIconOf(linearState?.type) ?? iconOf(state),
});
