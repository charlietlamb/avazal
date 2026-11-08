import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import type { MessageShare } from "@avazal/schema/chat/messages/message";
import { ChatLink } from "@/components/chat/chat-link";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { ObjectPill } from "@/objects/object-pill";
import { refOf } from "@/objects/ref-queries";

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
  const ref = sourceUrl ? refOf(sourceUrl) : null;
  if (ref && sourceUrl) {
    return (
      <ObjectPill
        fallbackIcon={null}
        objectRef={ref}
        text="View message"
        url={sourceUrl}
      />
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
