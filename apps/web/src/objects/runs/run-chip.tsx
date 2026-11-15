import { isFinal } from "@avazal/schema/agents/runs/events";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/overlays/preview-card";
import { Pill } from "@avazal/ui/components/pill/pill";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { AgentMark } from "@/components/agents/agent-mark";
import { OBJECT_PILL } from "@/objects/pill-class";
import { RunHoverCard } from "@/objects/runs/run-hover-card";
import { RunStatusGlyph } from "@/objects/runs/run-status";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

const RUN_CHIP_DELAY_MS = 400;

export function RunChip({ summary }: { readonly summary: SummaryOf<"Run"> }) {
  const openRun = useRunLinkClick(summary.id);
  return (
    <PreviewCard>
      <PreviewCardTrigger
        delay={RUN_CHIP_DELAY_MS}
        render={
          <Link
            className={cn(
              OBJECT_PILL,
              summary.state === "needs_input" && "bg-alpha-8",
              isFinal(summary.state) && "text-ink-muted"
            )}
            data-object={summary._tag}
            data-run-state={summary.state}
            onClick={openRun}
            search={{ run: summary.id }}
            to="/agents"
          />
        }
      >
        <AgentMark harness={summary.harness} size={16} />
        <Pill.Label>{summary.title}</Pill.Label>
        <RunStatusGlyph state={summary.state} />
      </PreviewCardTrigger>
      <PreviewCardContent className={cn(FLOATING_SURFACE, "w-85 rounded-lg")}>
        <RunHoverCard summary={summary} />
      </PreviewCardContent>
    </PreviewCard>
  );
}
