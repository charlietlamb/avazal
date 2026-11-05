import type { MessageShare as MessageShareAttachment } from "@avazal/schema/chat-message";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { optionalTsDate } from "@avazal/slack/ts";
import { Dot } from "@avazal/ui/components/dot";
import { plural } from "@avazal/ui/lib/plural";
import { dayLabel } from "@avazal/ui/lib/time-label";
import { ATTACHMENT_SURFACE } from "@/components/chat/attachment-source";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkScreenshots } from "@/components/chat/link-screenshots";
import { RichTextView } from "@/components/chat/rich-text";
import { SharedMessageLink } from "@/components/chat/shared-message-link";

export function MessageShare({
  share,
  sourceUrl,
}: {
  readonly sourceUrl?: string;
  readonly share: typeof MessageShareAttachment.Type;
}) {
  const { conversations, now, provider } = useChatDirectory();
  const conversation = conversations.get(share.conversationExternalId);
  const sentAt = optionalTsDate(share.messageId);
  const author = share.preview?.authorName ?? null;
  const replyCount = share.preview?.replyCount ?? 0;
  const content = mrkdwnToRichText(share.preview?.text ?? "Shared message");
  const place = [
    conversation?.name ? `in #${conversation.name}` : null,
    sentAt === null ? null : dayLabel(sentAt, now),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={ATTACHMENT_SURFACE}>
      <span className="flex min-w-0 flex-col gap-1">
        {author === null ? null : (
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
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
            <span className="truncate font-medium text-ink-menu text-label leading-5">
              {author}
            </span>
            {place === "" ? null : (
              <span className="shrink-0 text-ink-faint text-label leading-5">
                {place}
              </span>
            )}
          </span>
        )}
        <RichTextView className="leading-5.5" content={content} />
        <LinkScreenshots content={content} />
        {conversation === undefined &&
        sourceUrl === undefined &&
        replyCount === 0 ? null : (
          <span className="flex items-center gap-2.5 pt-0.5 text-xs leading-4">
            <SharedMessageLink
              conversation={conversation}
              provider={provider}
              share={share}
              sourceUrl={sourceUrl}
            />
            {conversation === undefined || replyCount === 0 ? null : <Dot />}
            {replyCount === 0 ? null : (
              <span className="text-ink-subtle">
                {plural(replyCount, "reply", "replies")}
              </span>
            )}
          </span>
        )}
      </span>
    </div>
  );
}
