import type { RunState } from "@avazal/harnesses/schema/run-state";
import {
  elapsed,
  isLive,
  STATE_LABEL,
} from "@avazal/schema/agents/runs/describe";
import { shortAge } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { useNow } from "@/agents/use-now";
import { isMarked, RunStateMark } from "@/components/agents/run-state-mark";

type Settled = "age" | "duration";

const clock = (
  state: RunState,
  from: Date,
  settledAt: Date,
  settled: Settled,
  now: Date
) => {
  if (isLive(state)) {
    return elapsed(from, now);
  }
  if (settled === "age") {
    return `${shortAge(settledAt, now)} ago`;
  }
  return elapsed(from, settledAt);
};

export function RunStatus({
  className,
  from,
  settled,
  settledAt,
  size,
  state,
}: {
  readonly className?: string;
  readonly from: Date;
  readonly settled: Settled;
  readonly settledAt: Date;
  readonly size?: number;
  readonly state: RunState;
}) {
  const now = useNow();
  const age = settled === "age";
  return (
    <span
      className={cn(
        "flex items-center gap-1.5",
        age ? "min-w-0 tabular-nums" : "shrink-0 text-ink-muted",
        className,
        age && state === "failed" && "text-destructive"
      )}
      data-run-status={state}
    >
      {(!age || isMarked(state)) && <RunStateMark size={size} state={state} />}
      <span className="truncate">
        {STATE_LABEL[state]} · {clock(state, from, settledAt, settled, now)}
      </span>
    </span>
  );
}
