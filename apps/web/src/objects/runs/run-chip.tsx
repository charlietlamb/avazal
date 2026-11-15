import { isFinal } from "@avazal/schema/agents/runs/events";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { HoverPreview } from "@avazal/ui/components/overlays/preview-card";
import { Pill } from "@avazal/ui/components/pill/pill";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { AgentMark } from "@/components/agents/agent-mark";
import { OBJECT_PILL } from "@/objects/pill-class";
import { RunHoverCard } from "@/objects/runs/run-hover-card";
import { RunStatusGlyph } from "@/objects/runs/run-status";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

export function RunChip({ summary }: { readonly summary: SummaryOf<"Run"> }) {
  const openRun = useRunLinkClick(summary.id);
  return (
    <HoverPreview
      card={<RunHoverCard summary={summary} />}
      className="w-85"
      trigger={
        <Link
          className={cn(
            OBJECT_PILL,
            summary.state === "needs_input" && "bg-alpha-8",
            isFinal(summary.state) && "text-ink-muted"
          )}
          data-object={summary._tag}
          data-run-state={summary.state}
          search={{ run: summary.id }}
          to="/agents"
          {...openRun}
        />
      }
    >
      <AgentMark harness={summary.harness} size={16} />
      <Pill.Label>{summary.title}</Pill.Label>
      <RunStatusGlyph state={summary.state} />
    </HoverPreview>
  );
}
