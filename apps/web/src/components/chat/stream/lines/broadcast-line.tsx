import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { ReplyIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

export function BroadcastLine({ message }: { readonly message: ChatMessage }) {
  if (message.thread === null) {
    return null;
  }
  const { rootId, rootPreview } = message.thread;
  return (
    <ChatLink
      className="group/broadcast flex h-4.5 min-w-0 items-center gap-1 text-xs leading-4"
      to={{
        kind: "conversation",
        conversationId: message.conversationId,
        threadId: rootId,
      }}
    >
      <ReplyIcon className="shrink-0 text-ink-faint" />
      <span className="shrink-0 text-ink-faint">
        {rootPreview === null ? "replied to a thread" : "replied to a thread:"}
      </span>
      {rootPreview === null ? null : (
        <span className="truncate font-medium text-ink-muted group-hover/broadcast:text-ink">
          {shortcodeText(rootPreview)}
        </span>
      )}
    </ChatLink>
  );
}
