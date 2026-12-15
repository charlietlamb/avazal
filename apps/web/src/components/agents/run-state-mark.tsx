import type { RunState } from "@avazal/harnesses/schema/run-state";
import { Badge } from "@avazal/ui/components/badge/badge";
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
        <Badge.Dot
          className={cn("bg-attention skeleton:bg-alpha-4", className)}
          data-mark="needs"
          tone="neutral"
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
