import { useAgentsWorking } from "@/chat/use-realtime";
import { MessageAgentLine } from "@/components/chat/agent-status/message-agent-line";
import { useMessage } from "@/components/chat/message/message-context";
import { ThreadSummary } from "@/components/chat/thread-summary";

export function MessageThread() {
  const { message } = useMessage().state;
  const working = useAgentsWorking(message.conversationId, message.id);
  return (
    <>
      <ThreadSummary message={message} />
      {working ? <MessageAgentLine message={message} /> : null}
    </>
  );
}
