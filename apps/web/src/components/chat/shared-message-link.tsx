import type { Conversation } from "@avazal/schema/chat";
import type { ChatProviderId } from "@avazal/schema/chat-ids";
import type { MessageShare } from "@avazal/schema/chat-message";
import { chatLinkTarget } from "@/chat/chat-link-target";
import { ChatLink } from "@/components/chat/chat-link";
import { MessageLinkPill } from "@/components/chat/message-link-pill";
import { ProviderMark } from "@/components/chat/provider-mark";

export function SharedMessageLink({
  conversation,
  provider,
  share,
  sourceUrl,
}: {
  readonly conversation: Conversation | undefined;
  readonly provider: ChatProviderId | null;
  readonly share: typeof MessageShare.Type;
  readonly sourceUrl?: string;
}) {
  const target = sourceUrl ? chatLinkTarget(sourceUrl) : null;
  if (target && sourceUrl) {
    return (
      <MessageLinkPill target={target} text="View message" url={sourceUrl} />
    );
  }
  return conversation ? (
    <ChatLink
      className="group/source inline-flex items-center gap-1.5 font-medium text-ink-muted hover:text-ink"
      to={{
        kind: "conversation",
        conversationId: conversation.id,
        threadId: null,
        messageId: share.messageId,
      }}
    >
      <ProviderMark
        className="size-3.5 shrink-0"
        provider={provider ?? "slack"}
      />
      View message
    </ChatLink>
  ) : null;
}
