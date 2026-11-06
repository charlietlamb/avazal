import { cn } from "@avazal/ui/lib/utils";
import { AgentStatusMarks } from "@/components/chat/agent-status/agent-status-marks";
import { AGENT_EXPIRES } from "@/components/chat/agent-status/agent-status-pill";
import { AgentStatusText } from "@/components/chat/agent-status/agent-status-text";
import type { AgentStatusView } from "@/components/chat/agent-status/use-agent-status-views";

export function ThreadSummaryAgents({
  agents,
}: {
  readonly agents: readonly AgentStatusView[];
}) {
  const [only] = agents;
  const single = agents.length === 1 && only !== undefined;
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        single && AGENT_EXPIRES
      )}
      data-design="agent-status"
      style={single ? { animationDelay: `${only.fadesAfterMs}ms` } : undefined}
    >
      <AgentStatusMarks agents={agents} size="xs" />
      <AgentStatusText
        className="agent-shimmer text-xs leading-4"
        lines={single ? only.lines : [`${agents.length} agents working`]}
      />
    </span>
  );
}
