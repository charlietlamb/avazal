import type { RunState } from "@avazal/harnesses/schema/run-state";
import { STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import { RunStateMark } from "@/components/agents/run-state-mark";
import { isSettled } from "@/components/shared/shared-run-meta";

export function SharedRunState({ state }: { readonly state: RunState }) {
  const settled = isSettled(state);
  return (
    <span
      className="flex h-5.5 shrink-0 items-center gap-1.5 rounded-item bg-chip px-2 font-medium text-ink-body text-xs"
      data-run-status={state}
    >
      {settled ? (
        <span aria-hidden className="size-1.5 rounded-full bg-success" />
      ) : (
        <RunStateMark size={10} state={state} />
      )}
      {settled ? "Done" : STATE_LABEL[state]}
    </span>
  );
}
