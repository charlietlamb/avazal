import { STEP_VERB } from "@avazal/schema/agents/runs/describe";
import type { Step } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";

export function StepList({ steps }: { readonly steps: readonly Step[] }) {
  return (
    <ul className="my-1.5 ml-1 flex flex-col gap-1 border-border border-l pl-3">
      {steps.map((step) => (
        <li
          className="flex min-w-0 items-baseline gap-2 text-xs leading-5"
          key={step.id}
        >
          <span className="shrink-0 text-ink-muted">
            {STEP_VERB[step.kind]}
          </span>
          <span className="min-w-0 truncate font-mono text-ink-body">
            {step.title}
          </span>
          {step.summary === null ? null : (
            <span
              className={cn(
                "shrink-0 text-ink-faint",
                step.outcome === "failed" && "text-destructive"
              )}
            >
              {step.summary}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
