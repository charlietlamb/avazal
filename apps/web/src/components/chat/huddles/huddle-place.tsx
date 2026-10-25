import type { ConversationId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import { conversationTitle } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { useConversationById } from "@/components/chat/surfaces/use-conversation-by-id";

export function HuddlePlace({
  className,
  conversationId,
  iconClassName,
}: {
  readonly className?: string;
  readonly conversationId: ConversationId;
  readonly iconClassName?: string;
}) {
  const { members } = useChatDirectory();
  const conversation = useConversationById()(conversationId);
  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      {conversation === undefined ? (
        <span className={cn("size-3 shrink-0", iconClassName)} />
      ) : (
        <ConversationIcon
          className={cn("size-3 shrink-0", iconClassName)}
          conversation={conversation}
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
