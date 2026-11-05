import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { AgentStatusMarks } from "@/components/chat/agent-status/agent-status-marks";
import { AgentStatusPill } from "@/components/chat/agent-status/agent-status-pill";
import { AgentStatusText } from "@/components/chat/agent-status/agent-status-text";
import { useAgentStatusViews } from "@/components/chat/agent-status/use-agent-status-views";

const MOST_PILLS = 2;

export function ThreadAgentStatus({
  conversationId,
  latestReplyAt,
  rootId,
}: {
  readonly conversationId: ConversationId;
  readonly latestReplyAt: Date;
  readonly rootId: ExternalId;
}) {
  const agents = useAgentStatusViews(conversationId, rootId, latestReplyAt);
  if (agents.length === 0) {
    return null;
  }
  return (
    <div
      className="flex shrink-0 flex-wrap gap-1.5 px-5 py-1.5"
      data-design="agent-status"
    >
      {agents.length > MOST_PILLS ? (
        <AgentStatusPill>
          <AgentStatusMarks agents={agents} size="row" />
          <AgentStatusText lines={[`${agents.length} agents working`]} />
        </AgentStatusPill>
      ) : (
        agents.map((agent) => (
          <AgentStatusPill fadesAfterMs={agent.fadesAfterMs} key={agent.key}>
            <AgentStatusMarks agents={[agent]} size="row" />
            <AgentStatusText lines={agent.lines} />
          </AgentStatusPill>
        ))
      )}
    </div>
  );
}
