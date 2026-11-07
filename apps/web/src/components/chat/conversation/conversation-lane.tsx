import type { ConversationId } from "@avazal/schema/chat/ids";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  conversationSpeaker,
  conversationTitle,
  conversationWithId,
} from "@/chat/directory/chat-directory";
import { HashIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ConversationLane({
  className,
  conversationId,
  mark,
  nameClassName,
}: {
  readonly className?: string;
  readonly conversationId: ConversationId;
  readonly mark?: ReactNode;
  readonly nameClassName?: string;
}) {
  const { conversations, me, members } = useChatDirectory();
  const conversation = conversationWithId(conversations, conversationId);
  const speaker =
    conversation === undefined
      ? null
      : conversationSpeaker(conversation, members, me);
  const glyph =
    conversation === undefined ? (
      <HashIcon />
    ) : (
      <ConversationIcon conversation={conversation} />
    );
  const avatar =
    speaker === null ? null : <ChatAvatar size="xs" speaker={speaker} />;
  return (
    <List.Lane className={cn("w-40 gap-2", className)}>
      <span className="flex size-4 shrink-0 items-center justify-center text-ink-faint [&_svg]:size-3.5">
        {mark ?? avatar ?? glyph}
      </span>
      <span
        className={cn(
          "truncate font-medium text-ink-menu text-label leading-4.5",
          nameClassName
        )}
      >
        {conversation === undefined
          ? "Conversation"
          : conversationTitle(conversation, members)}
      </span>
    </List.Lane>
  );
}
