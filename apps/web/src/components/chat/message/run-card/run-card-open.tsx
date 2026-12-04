import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

export function RunCardOpen({ run }: { readonly run: AgentRunId }) {
  const openRun = useRunLinkClick(run);
  return (
    <Link
      aria-label="Open run"
      className={cn("absolute inset-0 rounded-md outline-none", FOCUS_RING)}
      {...openRun}
      search={{ run }}
      to="/w/agents"
    />
  );
}
