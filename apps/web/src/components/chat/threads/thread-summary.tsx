import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { usePendingThread } from "@/chat/composer/outbox/use-pending-thread";
import { useAgentsWorking } from "@/chat/realtime/use-realtime";
import { WorkingThreadSummary } from "@/components/chat/agent-status/working-thread-summary";
import { ThreadSummaryBar } from "@/components/chat/threads/thread-summary-bar";

const NO_AGENTS = [] as const;

export function ThreadSummary({ message }: { readonly message: ChatMessage }) {
  const thread = usePendingThread(message);
  const working = useAgentsWorking(message.conversationId, message.id);
  if (working) {
    return <WorkingThreadSummary message={message} thread={thread} />;
  }
  if (thread === null || thread.replyCount === 0) {
    return null;
  }
  return (
    <ThreadSummaryBar agents={NO_AGENTS} message={message} thread={thread} />
  );
}
