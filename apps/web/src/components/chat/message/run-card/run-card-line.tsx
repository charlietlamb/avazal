import type { RunState } from "@avazal/harnesses/schema/run-state";
import {
  activityLine,
  isLive,
  recentSteps,
  stepText,
  summaryLine,
} from "@avazal/schema/agents/runs/describe";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";

export function RunCardLine({
  state,
  transcript,
}: {
  readonly state: RunState;
  readonly transcript: Transcript | undefined;
}) {
  if (!isLive(state)) {
    const summary = transcript === undefined ? "" : summaryLine(transcript);
    return (
      <span className="text-ink-body" title={summary}>
        {summary}
      </span>
    );
  }
  if (transcript === undefined || state === "queued") {
    return null;
  }
  const activity = activityLine(transcript);
  if (activity !== undefined) {
    return (
      <span aria-live="polite" className="agent-shimmer" data-run-activity="">
        {activity}
      </span>
    );
  }
  const step = recentSteps(transcript).at(-1);
  return (
    <span aria-live="polite" className="text-ink-muted">
      {step === undefined ? null : stepText(step)}
    </span>
  );
}
