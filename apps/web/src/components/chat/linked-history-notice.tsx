import type { Conversation } from "@avazal/schema/chat";
import { useSearch } from "@tanstack/react-router";
import { ChatLink } from "@/components/chat/chat-link";
import type { ConversationContent } from "@/components/chat/conversation-screen";

export function LinkedHistoryNotice({
  conversation,
  content,
}: {
  readonly conversation: Conversation;
  readonly content: ConversationContent;
}) {
  const search = useSearch({ strict: false });
  if (!search.message) {
    return null;
  }
  const messageId = search.thread ?? search.message;
  const found =
    content.loading ||
    content.messages.some((message) => message.id === messageId);
  return (
    <div className="flex items-center justify-between px-6 py-2 text-ink-muted text-xs">
      <span>
        {found ? "Viewing a linked message" : "This message is unavailable."}
      </span>
      <ChatLink
        className="hover:text-ink"
        to={{
          kind: "conversation",
          conversationId: conversation.id,
          threadId: null,
        }}
      >
        Back to latest messages
      </ChatLink>
    </div>
  );
}
