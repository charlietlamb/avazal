import {
  activityLine,
  askingNow,
  recentSteps,
  summaryLine,
} from "@avazal/schema/agents/runs/describe";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";
import { RunStepRow } from "@/components/chat/message/run-card/run-step-row";

const BODY = "box-content pt-0.5 pr-2.5 pb-2.5 pl-8.5";
const LIVE_HEIGHT = "h-15";
const SETTLED_HEIGHT = "h-4.5";
const STEPS_BESIDE_ACTIVITY = -2;

export function RunCardBody({
  live,
  transcript,
}: {
  readonly live: boolean;
  readonly transcript: Transcript | undefined;
}) {
  if (!live) {
    return (
      <p className={cn(BODY, SETTLED_HEIGHT, "truncate text-ink-muted")}>
        {transcript === undefined ? null : summaryLine(transcript)}
      </p>
    );
  }
  const question = transcript === undefined ? undefined : askingNow(transcript);
  if (question !== undefined) {
    return (
      <p className={cn(BODY, LIVE_HEIGHT, "line-clamp-3 font-medium text-ink")}>
        {question.text}
      </p>
    );
  }
  const activity =
    transcript === undefined ? "Starting…" : activityLine(transcript);
  const steps = transcript === undefined ? [] : recentSteps(transcript);
  return (
    <ul
      aria-live="polite"
      className={cn(BODY, LIVE_HEIGHT, "flex flex-col gap-1.5")}
    >
      {(activity === undefined
        ? steps
        : steps.slice(STEPS_BESIDE_ACTIVITY)
      ).map((step) => (
        <RunStepRow key={step.id} step={step} />
      ))}
      {activity === undefined ? null : (
        <li
          className="flex h-4 min-w-0 items-center gap-2"
          data-run-activity=""
        >
          <span className="flex size-3 shrink-0 items-center justify-center">
            <span className="size-1 animate-pulse rounded-full bg-ink-muted motion-reduce:animate-none" />
          </span>
          <span className="agent-shimmer truncate">{activity}</span>
        </li>
      )}
    </ul>
  );
}
