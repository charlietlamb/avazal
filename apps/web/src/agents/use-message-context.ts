import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useMessageSource } from "@/agents/use-message-source";
import type { RunContext } from "@/agents/use-run-context";

export function useMessageContext() {
  const sourceOf = useMessageSource();
  return (message: ChatMessage): RunContext => ({
    message,
    source: sourceOf(message),
  });
}
