import type { RunState } from "@avazal/schema/agents/runs/events";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import { WarningCircleIcon } from "@phosphor-icons/react";

const MARKED: ReadonlySet<RunState> = new Set([
  "needs_input",
  "queued",
  "working",
  "failed",
]);

export const isMarked = (state: RunState) => MARKED.has(state);

const WARNING_SIZE = { 10: "size-2.5!", 12: "size-3.5!" } as const;

export function RunStateMark({
  size = 12,
  state,
}: {
  readonly size?: keyof typeof WARNING_SIZE;
  readonly state: RunState;
}) {
  switch (state) {
    case "needs_input":
      return (
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full bg-attention skeleton:bg-alpha-4"
          data-mark="needs"
        />
      );
    case "queued":
    case "working":
      return (
        <RingSpinner className="text-ink-faint" size={size} strokeWidth={1.6} />
      );
    case "failed":
      return (
        <WarningCircleIcon
          aria-hidden
          className={cn(WARNING_SIZE[size], "shrink-0 text-destructive!")}
          data-mark="failed"
        />
      );
    default:
      return null;
  }
}
