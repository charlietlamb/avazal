import type { Conversation } from "@avazal/schema/chat/chat";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { ConversationMark } from "@/components/chat/conversation/conversation-mark";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

/* The "in # design" a pane title trails: where the thread or item lives. */
export function InConversation({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { members } = useChatDirectory();
  return (
    <span className="flex min-w-0 items-center gap-1 text-ink-faint">
      in
      <span className="flex min-w-0 items-center gap-1 text-ink-subtle">
        <ConversationMark className="size-3.5" conversation={conversation} />
        <span className="truncate font-medium">
          {conversationTitle(conversation, members)}
        </span>
      </span>
    </span>
  );
}
