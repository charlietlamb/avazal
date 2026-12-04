import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { HoverPreview } from "@avazal/ui/components/overlays/preview-card";
import { inlineRefClass } from "@avazal/ui/lib/text/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunStateMark } from "@/components/agents/run-state-mark";
import { RunHoverCard } from "@/objects/runs/run-hover-card";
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
            inlineRefClass(),
            summary.state === "needs_input" && "bg-alpha-8",
            isFinal(summary.state) && "text-ink-muted"
          )}
          data-object={summary._tag}
          data-run-state={summary.state}
          search={{ run: summary.id }}
          to="/w/agents"
          {...openRun}
        />
      }
    >
      <InlineRef.Icon>
        <AgentMark harness={summary.harness} size={16} />
      </InlineRef.Icon>
      <InlineRef.Label>{summary.title}</InlineRef.Label>
      <RunStateMark size={10} state={summary.state} />
    </HoverPreview>
  );
}
