import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { messageQuote } from "@/agents/message-quote";
import { useMessageSource } from "@/agents/use-message-source";
import type { RunContext } from "@/agents/use-new-run";
import { conversationWithId } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useMessageContext() {
  const sourceOf = useMessageSource();
  const { conversations } = useChatDirectory();
  return (message: ChatMessage): RunContext => ({
    quote: messageQuote(message),
    replyInThread:
      conversationWithId(conversations, message.conversationId)?.shared ===
      "none",
    source: sourceOf(message),
  });
}
