import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { AgentMark } from "@/components/agents/agent-mark";

/* Paper V4: where an artifact came from, the agent that made it, in the header. */
export function AgentSource({
  summary,
}: {
  readonly summary: SummaryOf<"Artifact">;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-ink-faint">
      <AgentMark harness={summary.harness} size={16} />
      <span className="truncate">
        {HARNESS_INFO[summary.harness].name}
        {summary.source === null ? null : ` · ${summary.source}`}
      </span>
    </span>
  );
}
