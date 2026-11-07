import type { AgentStatusView } from "@/components/chat/agent-status/use-agent-status-views";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";

export function AgentStatusMarks({
  agents,
  size,
}: {
  readonly agents: readonly AgentStatusView[];
  readonly size: "row" | "xs";
}) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {agents.map((agent) => (
        <ChatAvatar key={agent.key} size={size} speaker={agent.speaker} />
      ))}
    </span>
  );
}
