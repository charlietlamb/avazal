import { Pill } from "@avazal/ui/components/pill";
import { HashIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import type { InlineProps } from "@/components/chat/rich/inline-props";

export function ChannelInline({
  inline: { conversationExternalId },
}: InlineProps<"ConversationMention">) {
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(conversationExternalId);
  if (conversation === undefined) {
    return (
      <Pill className="gap-1" variant="inline">
        <Pill.Icon render={<HashIcon weight="bold" />} />
        <Pill.Label>channel</Pill.Label>
      </Pill>
    );
  }
  const Icon = conversation.kind === "private" ? LockSimpleIcon : HashIcon;
  return (
    <Pill
      aria-label={`#${conversation.name ?? "channel"}`}
      className="gap-1"
      render={
        <ChatLink
          to={{
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          }}
        />
      }
      variant="inline"
    >
      <Pill.Icon render={<Icon weight="bold" />} />
      <Pill.Label>{conversation.name ?? "channel"}</Pill.Label>
    </Pill>
  );
}
