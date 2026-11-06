import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { AgentStatusMarks } from "@/components/chat/agent-status/agent-status-marks";
import { AGENT_EXPIRES } from "@/components/chat/agent-status/agent-status-pill";
import { AgentStatusText } from "@/components/chat/agent-status/agent-status-text";
import { useAgentStatusViews } from "@/components/chat/agent-status/use-agent-status-views";
import { ChatLink } from "@/components/chat/chat-link";

export function MessageAgentLine({
  message,
}: {
  readonly message: ChatMessage;
}) {
  const agents = useAgentStatusViews(
    message.conversationId,
    message.id,
    message.thread?.latestReplyAt ?? null
  );
  const [only] = agents;
  if (only === undefined) {
    return null;
  }
  const single = agents.length === 1;
  return (
    <ChatLink
      className={cn(
        "flex h-6 w-fit max-w-full shrink-0 items-center gap-1.5 outline-none",
        single && AGENT_EXPIRES
      )}
      data-design="agent-status"
      style={single ? { animationDelay: `${only.fadesAfterMs}ms` } : undefined}
      to={{
        kind: "conversation",
        conversationId: message.conversationId,
        threadId: message.id,
      }}
    >
      <AgentStatusMarks agents={agents} size="xs" />
      <AgentStatusText
        className="agent-shimmer"
        lines={single ? only.lines : [`${agents.length} agents working`]}
      />
    </ChatLink>
  );
}
