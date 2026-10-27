import type { MessageShare as MessageShareAttachment } from "@avazal/schema/chat-message";
import { chatDay } from "@/chat/chat-time";
import { tsToDate } from "@/chat/message-ts";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { QuoteBar } from "@/components/chat/quote-bar";

export function MessageShare({
  share,
}: {
  readonly share: typeof MessageShareAttachment.Type;
}) {
  const { conversations, now } = useChatDirectory();
  const conversation = conversations.get(share.conversationExternalId);
  const sentAt = tsToDate(share.messageId);
  const author = share.preview?.authorName ?? null;
  const place = [
    conversation?.name ? `in #${conversation.name}` : null,
    sentAt === null ? null : chatDay(sentAt, now),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex w-120 max-w-full gap-2.5">
      <QuoteBar />
      <span className="flex min-w-0 flex-col gap-0.5">
        {author === null ? null : (
          <span className="flex items-center gap-1.5">
            <ChatAvatar
              size="xs"
              speaker={{
                id: author,
                name: author,
                imageUrl: share.preview?.authorIconUrl ?? null,
                emoji: null,
                isApp: false,
              }}
            />
            <span className="font-medium text-ink text-label">{author}</span>
            {place === "" ? null : (
              <span className="text-ink-subtle text-xs">{place}</span>
            )}
          </span>
        )}
        <span className="text-ink-secondary text-label">
          {share.preview?.text ?? "Shared message"}
        </span>
        {conversation === undefined ? null : (
          <ChatLink
            className="w-fit text-ink-subtle text-xs hover:text-ink"
            to={{
              kind: "conversation",
              conversationId: conversation.id,
              threadId: null,
            }}
          >
            View message
          </ChatLink>
        )}
      </span>
    </div>
  );
}
