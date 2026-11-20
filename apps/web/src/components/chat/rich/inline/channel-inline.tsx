import type { Conversation } from "@avazal/schema/chat/chat";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { LockIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationMark } from "@/components/chat/conversation/conversation-mark";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

function ChannelGlyph({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  if (conversation.shared !== "none") {
    return <ConversationMark conversation={conversation} />;
  }
  return conversation.kind === "private" ? <LockIcon /> : "#";
}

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
  return (
    <InlineRef
      render={
        <ChatLink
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
      <InlineRef.Label>{conversation.name ?? "channel"}</InlineRef.Label>
    </InlineRef>
  );
}
