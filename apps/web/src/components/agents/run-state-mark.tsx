import type { RunState } from "@avazal/schema/agents/runs/events";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { WarningCircleIcon } from "@phosphor-icons/react";

const MARKED: ReadonlySet<RunState> = new Set([
  "needs_input",
  "queued",
  "working",
  "failed",
]);

export const isMarked = (state: RunState) => MARKED.has(state);

export function RunStateMark({ state }: { readonly state: RunState }) {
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
        <RingSpinner className="text-ink-faint" size={12} strokeWidth={1.6} />
      );
    case "failed":
      return (
        <WarningCircleIcon
          aria-hidden
          className="size-3.5! shrink-0 text-destructive!"
          data-mark="failed"
        />
      );
    default:
      return null;
  }
}
