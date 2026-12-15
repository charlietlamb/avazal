import type { Step } from "@avazal/schema/agents/runs/transcript";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { StepLine } from "@/components/agents/thread/step-line";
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
        <StepLine step={step} />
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
