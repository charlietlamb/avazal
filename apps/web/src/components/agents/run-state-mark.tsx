import type { RunState } from "@avazal/harnesses/schema/run-state";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";

const MARKED: ReadonlySet<RunState> = new Set([
  "needs_input",
  "queued",
  "working",
  "failed",
]);

export const isMarked = (state: RunState) => MARKED.has(state);

export function RunStateMark({
  className,
  size = 12,
  state,
}: {
  readonly className?: string;
  readonly size?: number;
  readonly state: RunState;
}) {
  switch (state) {
    case "needs_input":
      return (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full bg-attention skeleton:bg-alpha-4",
            className
          )}
          data-mark="needs"
        />
      );
    case "queued":
    case "working":
      return (
        <RingSpinner
          className={cn("text-ink-faint", className)}
          size={size}
          strokeWidth={1.6}
        />
      );
    case "failed":
      return (
        <WarningCircleIcon
          aria-hidden
          className={cn("shrink-0 text-destructive", className)}
          data-mark="failed"
          size={size}
        />
      );
    case "review":
    case "done":
      return (
        <CheckIcon
          aria-hidden
          className={className}
          size={size}
          weight="bold"
        />
      );
    default:
      return (
        <XIcon aria-hidden className={className} size={size} weight="bold" />
      );
  }
}
