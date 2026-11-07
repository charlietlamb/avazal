import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useOutboxEntries } from "@/chat/composer/chat-write";
import { withPendingReplies } from "@/chat/composer/thread-summary";
import { useChatDirectory } from "@/components/chat/chat-context";

export function usePendingThread(message: ChatMessage) {
  const entries = useOutboxEntries();
  const { me } = useChatDirectory();
  return withPendingReplies(message, entries, me);
}
