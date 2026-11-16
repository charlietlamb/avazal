import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { useMessageSource } from "@/agents/use-message-source";
import type { RunContext } from "@/agents/use-new-run";
import { conversationWithId } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useMessageContext() {
  const sourceOf = useMessageSource();
  const { conversations } = useChatDirectory();
  return (message: ChatMessage): RunContext => ({
    quote: plainText(message.content),
    replyInThread:
      conversationWithId(conversations, message.conversationId)?.shared ===
      "none",
    source: sourceOf(message),
  });
}
