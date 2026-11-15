import {
  openQuestion,
  recentSteps,
  summaryLine,
} from "@avazal/schema/agents/runs/describe";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";
import { RunStepRow } from "@/components/chat/message/run-card/run-step-row";

const BODY = "box-content pt-0.5 pr-2.5 pb-2.5 pl-8.5";
const LIVE_HEIGHT = "h-15";
const SETTLED_HEIGHT = "h-4.5";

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
  const question =
    transcript === undefined ? undefined : openQuestion(transcript);
  if (question !== undefined) {
    return (
      <p className={cn(BODY, LIVE_HEIGHT, "line-clamp-3 font-medium text-ink")}>
        {question.text}
      </p>
    );
  }
  const steps = transcript === undefined ? [] : recentSteps(transcript);
  return (
    <ul className={cn(BODY, LIVE_HEIGHT, "flex flex-col gap-1.5")}>
      {steps.length === 0 ? (
        <li className="h-4 text-ink-faint">Starting…</li>
      ) : (
        steps.map((step) => <RunStepRow key={step.id} step={step} />)
      )}
    </ul>
  );
}
