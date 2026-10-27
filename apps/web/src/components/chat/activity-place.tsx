import type { Conversation } from "@avazal/schema/chat";
import { conversationTitle, isDirect } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ThreadInIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";

export function ActivityPlace({
  conversation,
  thread,
}: {
  readonly conversation: Conversation | null;
  readonly thread: boolean;
}) {
  const { members } = useChatDirectory();
  if (conversation === null) {
    return null;
  }
  const title = conversationTitle(conversation, members);
  if (isDirect(conversation)) {
    return (
      <span className="truncate">
        {conversation.kind === "group" ? title : "Direct message"}
      </span>
    );
  }
  if (thread) {
    return (
      <>
        <ThreadInIcon className="size-3 shrink-0 text-ink-subtle" />
        <span className="truncate">Thread in {title}</span>
      </>
    );
  }
  return (
    <>
      <ConversationIcon
        className="size-3 shrink-0 text-ink-subtle"
        conversation={conversation}
      />
      <span className="truncate">{title}</span>
    </>
  );
}
