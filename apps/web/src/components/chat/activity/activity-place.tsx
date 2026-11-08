import type { Conversation } from "@avazal/schema/chat/chat";
import {
  conversationTitle,
  isDirect,
  type Members,
} from "@/chat/directory/chat-directory";
import { ThreadInIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ActivityPlace({
  conversation,
  members: known,
  thread,
}: {
  readonly conversation: Conversation | null | undefined;
  readonly members?: Members;
  readonly thread: boolean;
}) {
  const directory = useChatDirectory();
  const members = known ?? directory.members;
  if (conversation === null || conversation === undefined) {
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
