import type {
  ChatMessage,
  MessageShare as MessageShareAttachment,
} from "@avazal/schema/chat/messages/message";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { optionalTsDate } from "@avazal/slack/mapping/ts";
import { Dot } from "@avazal/ui/components/dot";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import {
  sharedMessagePlace,
  sharedMessageTime,
} from "@/chat/messages/shared-message-content";
import { AppBlocks } from "@/components/chat/blocks/app-blocks";
import { ChatLink } from "@/components/chat/chat-link";
import { ATTACHMENT_SURFACE } from "@/components/chat/files/attachment-source";
import { SharedMessageFiles } from "@/components/chat/files/shared-message-files";
import { LinkScreenshots } from "@/components/chat/media/link-screenshots";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { SharedMessageLink } from "@/components/chat/message/shared-message-link";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

function SharedMessageBody({
  share,
}: {
  readonly share: typeof MessageShareAttachment.Type;
}) {
  const { provider } = useChatDirectory();
  const blocks =
    provider === null || share.preview?.blocks === undefined
      ? []
      : APP_CONTENT[provider](share.preview.blocks);
  if (blocks.length > 0) {
    return <AppBlocks blocks={blocks} card />;
  }
  const content = mrkdwnToRichText(share.preview?.text ?? "Shared message");
  return (
    <>
      <RichTextView className="leading-5.5" content={content} />
      <LinkScreenshots content={content} />
    </>
  );
}

export function MessageShare({
  message,
  share,
  sourceUrl,
}: {
  readonly message: ChatMessage;
  readonly sourceUrl?: string;
  readonly share: typeof MessageShareAttachment.Type;
}) {
  const { conversations, now, provider } = useChatDirectory();
  const conversation = conversations.get(share.conversationExternalId);
  const sentAt = optionalTsDate(share.messageId);
  const author = share.preview?.authorName ?? null;
  const replyCount = share.preview?.replyCount ?? 0;
  const place = sharedMessagePlace(conversation, share.preview?.inThread);
  const fileIds = new Set(share.fileIds ?? []);
  const files = message.files.filter((file) => fileIds.has(file.id));
  return (
    <div
      className={cn(
        ATTACHMENT_SURFACE,
        "relative",
        conversation === undefined ? "cursor-default" : "cursor-pointer"
      )}
      data-message-share=""
    >
      {conversation === undefined ? null : (
        <ChatLink
          aria-hidden
          className="absolute inset-0 rounded-lg"
          tabIndex={-1}
          to={{
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
            messageId: share.messageId,
          }}
        />
      )}
      <span className="pointer-events-none relative flex min-w-0 flex-col gap-1 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        {author === null ? null : (
          <span className="flex min-w-0 items-center gap-2 pb-0.5">
            <ChatAvatar
              size="md"
              speaker={{
                id: author,
                name: author,
                imageUrl: share.preview?.authorIconUrl ?? null,
                emoji: null,
                isApp: false,
              }}
            />
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="truncate font-medium text-ink-menu text-label leading-5">
                  {author}
                </span>
                {sentAt === null ? null : (
                  <span className="shrink-0 text-ink-faint text-label leading-5">
                    {sharedMessageTime(sentAt, now)}
                  </span>
                )}
              </span>
              {place === null ? null : (
                <span className="truncate text-ink-faint text-label leading-5">
                  {place}
                </span>
              )}
            </span>
          </span>
        )}
        <SharedMessageBody share={share} />
        <SharedMessageFiles files={files} message={message} />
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
