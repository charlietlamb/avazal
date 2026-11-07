import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { mentionClass } from "@avazal/ui/lib/text/mention";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import type { InlineProps } from "@/components/chat/rich/inline-props";

export function ChannelInline({
  inline: { conversationExternalId },
}: InlineProps<"ConversationMention">) {
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(conversationExternalId);
  if (conversation === undefined) {
    return <span className={mentionClass("mention")}>#channel</span>;
  }
  return (
    <ChatLink
      className={cn(mentionClass("mention"), `outline-none ${FOCUS_RING}`)}
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
      }}
    >
      #{conversation.name ?? "channel"}
    </ChatLink>
  );
}
