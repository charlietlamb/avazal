import type { Conversation } from "@avazal/schema/chat/chat";
import { conversationTitle, isChannel } from "@/chat/directory/chat-directory";
import { LockIcon } from "@/components/chat/chat-icons";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MessageRefPlace({
  conversation,
}: {
  readonly conversation: Conversation | undefined;
}) {
  const { members } = useChatDirectory();
  return (
    <span className="flex min-w-0 shrink-[2] items-center gap-0.5 font-medium text-ink-secondary [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:text-ink-muted">
      {conversation === undefined ? <LockIcon /> : null}
      {isChannel(conversation) ? (
        <ChannelGlyph conversation={conversation} />
      ) : null}
      <span className="truncate">
        {conversation === undefined
          ? "a private conversation"
          : conversationTitle(conversation, members)}
      </span>
    </span>
  );
}
