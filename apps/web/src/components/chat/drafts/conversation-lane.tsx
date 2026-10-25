import type { ConversationId } from "@avazal/schema/chat-ids";
import {
  conversationSpeaker,
  conversationTitle,
  conversationWithId,
} from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HashIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";

export function ConversationLane({
  conversationId,
}: {
  readonly conversationId: ConversationId;
}) {
  const { conversations, me, members } = useChatDirectory();
  const conversation = conversationWithId(conversations, conversationId);
  const speaker =
    conversation === undefined
      ? null
      : conversationSpeaker(conversation, members, me);
  return (
    <span className="flex w-37.5 shrink-0 items-center gap-1.5">
      {speaker === null ? (
        <span className="flex size-3.5 shrink-0 items-center justify-center text-ink-subtle [&_svg]:size-3">
          {conversation === undefined ? (
            <HashIcon />
          ) : (
            <ConversationIcon conversation={conversation} />
          )}
        </span>
      ) : (
        <ChatAvatar
          className="size-3.5 rounded-xs"
          size="xs"
          speaker={speaker}
        />
      )}
      <span className="truncate font-medium text-ink text-label leading-4.5">
        {conversation === undefined
          ? "Conversation"
          : conversationTitle(conversation, members)}
      </span>
    </span>
  );
}
