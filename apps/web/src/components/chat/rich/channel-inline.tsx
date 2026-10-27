import { cn } from "@avazal/ui/lib/utils";
import { HashIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { PILL_ICON, PillLabel } from "@/components/chat/inline-pill";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { PILL } from "@/components/chat/rich/pill-styles";

export function ChannelInline({
  inline: { conversationExternalId },
}: InlineProps<"ConversationMention">) {
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(conversationExternalId);
  const pill = cn(PILL, "gap-1");
  if (conversation === undefined) {
    return (
      <span className={pill}>
        <HashIcon className={PILL_ICON} weight="bold" />
        <PillLabel>channel</PillLabel>
      </span>
    );
  }
  const Icon = conversation.kind === "private" ? LockSimpleIcon : HashIcon;
  return (
    <ChatLink
      aria-label={`#${conversation.name ?? "channel"}`}
      className={pill}
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
      }}
    >
      <Icon className={PILL_ICON} weight="bold" />
      <PillLabel>{conversation.name ?? "channel"}</PillLabel>
    </ChatLink>
  );
}
