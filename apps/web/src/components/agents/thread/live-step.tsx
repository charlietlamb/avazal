import { STEP_VERB } from "@avazal/schema/agents/runs/describe";
import type { Step } from "@avazal/schema/agents/runs/transcript";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";

export function LiveStep({ step }: { readonly step: Step }) {
  return (
    <div
      aria-live="off"
      className="mt-1.5 overflow-hidden rounded-lg border border-border"
      data-live-step=""
    >
      <div className="flex h-8 items-center gap-2 px-3 text-xs">
        <RingSpinner className="text-ink-muted" size={12} strokeWidth={1.6} />
        <span className="shrink-0 text-ink-muted">
          Running {STEP_VERB[step.kind].toLowerCase()}
        </span>
        <span className="min-w-0 truncate font-mono text-ink-body">
          {step.title}
        </span>
      </div>
      {step.output === "" ? null : (
        <div className="flex max-h-28 flex-col-reverse overflow-y-auto border-border-subtle border-t">
          <pre className="whitespace-pre-wrap break-all px-3 py-2 font-mono text-2xs text-ink-muted leading-4">
            {step.output}
          </pre>
        </div>
      )}
    </div>
  );
}
