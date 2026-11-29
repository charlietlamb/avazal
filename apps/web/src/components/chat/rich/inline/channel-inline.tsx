import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { ChatLink } from "@/components/chat/chat-link";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ChannelInline({
  inline: { conversationExternalId },
}: InlineProps<"ConversationMention">) {
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(conversationExternalId);
  if (conversation === undefined) {
    return (
      <InlineRef>
        <InlineRef.Icon>#</InlineRef.Icon>
        <InlineRef.Label>channel</InlineRef.Label>
      </InlineRef>
    );
  }
  const name = conversation.name ?? "channel";
  return (
    <InlineRef
      render={
        <ChatLink
          aria-label={`#${name}`}
          to={{
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          }}
        />
      }
    >
      <InlineRef.Icon>
        <ChannelGlyph conversation={conversation} />
      </InlineRef.Icon>
      <InlineRef.Label>{name}</InlineRef.Label>
    </InlineRef>
  );
}
