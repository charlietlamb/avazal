import { stepSubject, stepVerb } from "@avazal/schema/agents/runs/describe";
import type { Step } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";

export function StepLine({
  step,
  summary = null,
}: {
  readonly step: Step;
  readonly summary?: Step["summary"];
}) {
  return (
    <>
      <span className="shrink-0 text-ink-muted">{stepVerb(step)}</span>
      <span className="min-w-0 truncate font-mono text-ink-body">
        {stepSubject(step)}
      </span>
      {summary === null ? null : (
        <span
          className={cn(
            "shrink-0 text-ink-faint",
            step.outcome === "failed" && "text-destructive"
          )}
        >
          {summary}
        </span>
      )}
    </>
  );
}
