import type { Conversation } from "@avazal/schema/chat/chat";
import { ClockIcon } from "@/components/chat/composer/frame/composer-icons";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";

export function ChannelRowIcon({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <span className="flex w-3.5 shrink-0 justify-center">
      {conversation.shared === "pending" ? (
        <ClockIcon className="text-ink-subtle" />
      ) : (
        <ConversationIcon conversation={conversation} />
      )}
    </span>
  );
}
