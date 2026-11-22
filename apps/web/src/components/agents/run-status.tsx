import {
  elapsed,
  isLive,
  STATE_LABEL,
} from "@avazal/schema/agents/runs/describe";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { shortAge } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { useNow } from "@/agents/use-now";
import { isMarked, RunStateMark } from "@/components/agents/run-state-mark";

export function RunStatus({
  className,
  run,
  state,
}: {
  readonly className?: string;
  readonly run: RunView;
  readonly state: RunState;
}) {
  const now = useNow();
  const time = isLive(state)
    ? elapsed(run.createdAt, now)
    : `${shortAge(run.updatedAt, now)} ago`;
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 tabular-nums",
        className,
        state === "failed" && "text-destructive"
      )}
      data-run-status={state}
    >
      {isMarked(state) && <RunStateMark state={state} />}
      <span className="truncate">
        {STATE_LABEL[state]} · {time}
      </span>
    </span>
  );
}
