import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useAgentStatusViews } from "@/components/chat/agent-status/use-agent-status-views";
import { ThreadSummaryBar } from "@/components/chat/threads/thread-summary-bar";

export function WorkingThreadSummary({
  message,
  thread,
}: {
  readonly message: ChatMessage;
  readonly thread: ChatMessage["thread"];
}) {
  const agents = useAgentStatusViews(
    message.conversationId,
    message.id,
    thread?.latestReplyAt ?? null
  );
  if (agents.length === 0 && (thread?.replyCount ?? 0) === 0) {
    return null;
  }
  return <ThreadSummaryBar agents={agents} message={message} thread={thread} />;
}
