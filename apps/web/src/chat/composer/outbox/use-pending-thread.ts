import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useOutboxEntries } from "@/chat/composer/sending/chat-write";
import { withPendingReplies } from "@/chat/composer/sending/thread-summary";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function usePendingThread(message: ChatMessage) {
  const entries = useOutboxEntries();
  const { me } = useChatDirectory();
  return withPendingReplies(message, entries, me);
}
