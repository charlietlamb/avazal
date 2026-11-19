import { stepSubject, stepVerb } from "@avazal/schema/agents/runs/describe";
import type { Step } from "@avazal/schema/agents/runs/transcript";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { StepOutput } from "@/components/agents/thread/step-output";

export function LiveStep({ step }: { readonly step: Step }) {
  return (
    <div
      aria-live="off"
      className="mt-1.5 overflow-hidden rounded-lg border border-border"
      data-live-step=""
    >
      <div className="flex h-8 items-center gap-2 px-3 text-xs">
        <RingSpinner className="text-ink-muted" size={12} strokeWidth={1.6} />
        <span className="shrink-0 text-ink-muted">{stepVerb(step)}</span>
        <span className="min-w-0 truncate font-mono text-ink-body">
          {stepSubject(step)}
        </span>
      </div>
      {step.output === "" ? null : (
        <StepOutput
          className="border-border-subtle border-t"
          text={step.output}
        />
      )}
    </div>
  );
}
