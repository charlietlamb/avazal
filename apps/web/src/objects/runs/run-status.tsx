import type { RunState } from "@avazal/schema/agents/runs/events";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { CheckIcon, XIcon } from "@phosphor-icons/react";

export function RunStatusGlyph({
  size = 10,
  state,
}: {
  readonly size?: number;
  readonly state: RunState;
}) {
  switch (state) {
    case "queued":
    case "working":
      return <RingSpinner size={size} strokeWidth={1.6} />;
    case "needs_input":
      return <span className="size-1.5 shrink-0 rounded-full bg-current" />;
    case "review":
    case "done":
      return <CheckIcon aria-hidden="true" size={size} weight="bold" />;
    default:
      return <XIcon aria-hidden="true" size={size} weight="bold" />;
  }
}
