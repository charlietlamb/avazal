import type { MessageShare as MessageShareAttachment } from "@avazal/schema/chat-message";
import { chatDay } from "@/chat/chat-time";
import { tsToDate } from "@/chat/message-ts";
import { repliesLabel } from "@/chat/thread-rows";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { DotSeparator } from "@/components/chat/dot-separator";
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
  const replyCount = share.preview?.replyCount ?? 0;
  const place = [
    conversation?.name ? `in #${conversation.name}` : null,
    sentAt === null ? null : chatDay(sentAt, now),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex w-140 max-w-full gap-3">
      <QuoteBar />
      <span className="flex min-w-0 flex-col gap-1 py-0.5">
        {author === null ? null : (
          <span className="flex min-w-0 items-center gap-1.5">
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
            <span className="truncate font-semibold text-ink-menu text-label leading-4.5">
              {author}
            </span>
            {place === "" ? null : (
              <span className="shrink-0 text-ink-subtle text-xs leading-4">
                {place}
              </span>
            )}
          </span>
        )}
        <span className="text-ink-body text-message">
          {share.preview?.text ?? "Shared message"}
        </span>
        {conversation === undefined && replyCount === 0 ? null : (
          <span className="flex items-center gap-2.5 pt-0.5 text-xs leading-4">
            {conversation === undefined ? null : (
              <ChatLink
                className="font-medium text-ink-muted hover:text-ink"
                to={{
                  kind: "conversation",
                  conversationId: conversation.id,
                  threadId: null,
                }}
              >
                View message
              </ChatLink>
            )}
            {conversation === undefined || replyCount === 0 ? null : (
              <DotSeparator />
            )}
            {replyCount === 0 ? null : (
              <span className="text-ink-subtle">
                {repliesLabel(replyCount)}
              </span>
            )}
          </span>
        )}
      </span>
    </div>
  );
}
