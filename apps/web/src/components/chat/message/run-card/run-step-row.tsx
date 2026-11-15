import { stepText } from "@avazal/schema/agents/runs/describe";
import type { Step } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon, XIcon } from "@phosphor-icons/react";

const GLYPH_SIZE = 12;

function StepGlyph({ outcome }: { readonly outcome: Step["outcome"] }) {
  switch (outcome) {
    case "running":
      return (
        <span className="flex size-3 shrink-0 items-center justify-center">
          <span className="size-1 rounded-full bg-ink" />
        </span>
      );
    case "ok":
      return <CheckIcon aria-hidden="true" size={GLYPH_SIZE} />;
    default:
      return <XIcon aria-hidden="true" size={GLYPH_SIZE} />;
  }
}

export function RunStepRow({ step }: { readonly step: Step }) {
  const running = step.outcome === "running";
  return (
    <li className="flex h-4 min-w-0 items-center gap-2 text-ink-subtle">
      <StepGlyph outcome={step.outcome} />
      <span
        className={cn(
          "truncate",
          running ? "font-medium text-ink-menu" : "text-ink-faint"
        )}
      >
        {stepText(step)}
      </span>
    </li>
  );
}
