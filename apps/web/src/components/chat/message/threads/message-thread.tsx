import { useMessage } from "@/components/chat/message/message-context";
import { ThreadSummary } from "@/components/chat/threads/thread-summary";

export function MessageThread() {
  const { message } = useMessage().state;
  return <ThreadSummary message={message} />;
}
