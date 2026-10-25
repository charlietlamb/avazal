import type { ChatMessage } from "@avazal/schema/chat-message";
import { ReplyIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

export function BroadcastLine({ message }: { readonly message: ChatMessage }) {
  if (message.thread === null) {
    return null;
  }
  return (
    <ChatLink
      className="flex items-center gap-1.5 text-ink-subtle text-xs hover:text-ink-muted"
      to={{
        kind: "conversation",
        conversationId: message.conversationId,
        threadId: message.thread.rootId,
      }}
    >
      <ReplyIcon />
      replied to a thread
    </ChatLink>
  );
}
