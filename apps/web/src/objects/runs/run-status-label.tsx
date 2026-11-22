import { STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import type { RunState } from "@avazal/schema/agents/runs/events";
import { cn } from "@avazal/ui/lib/utils";
import { useElapsed } from "@/agents/use-elapsed";
import { RunStateMark } from "@/components/agents/run-state-mark";

export function RunStatusLabel({
  className,
  from,
  settledAt,
  size = 10,
  state,
}: {
  readonly className?: string;
  readonly from: Date;
  readonly settledAt: Date;
  readonly size?: number;
  readonly state: RunState;
}) {
  const took = useElapsed(state, from, settledAt);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-ink-muted",
        className
      )}
    >
      <RunStateMark size={size} state={state} />
      {STATE_LABEL[state]} · {took}
    </span>
  );
}
