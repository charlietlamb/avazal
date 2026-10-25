import type {
  Attachment,
  MessageShare as MessageShareAttachment,
  ProviderBlocks,
} from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { chatDay } from "@/chat/chat-time";
import { tsToDate } from "@/chat/message-ts";
import { AppBlocks } from "@/components/chat/app-blocks";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ColorBar, LegacyCard } from "@/components/chat/legacy-card";
import { UnfurlCard } from "@/components/chat/unfurl-card";

function MessageShare({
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
      <span className="w-0.5 shrink-0 rounded-full bg-edge" />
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

function FramedBlocks({
  attachment,
}: {
  readonly attachment: typeof ProviderBlocks.Type;
}) {
  const blocks = APP_CONTENT[attachment.provider](attachment.payload);
  const frame = attachment.frame ?? null;
  if (frame === null) {
    return <AppBlocks blocks={blocks} />;
  }
  return (
    <div
      className={cn(
        ATTACHMENT_CARD,
        "relative gap-1",
        frame.color !== null && "pl-3.5"
      )}
    >
      {frame.source === null ? null : (
        <AttachmentSource iconUrl={frame.iconUrl} label={frame.source} />
      )}
      <AppBlocks blocks={blocks} />
      <ColorBar color={frame.color} />
    </div>
  );
}

export function ChatAttachment({
  attachment,
}: {
  readonly attachment: Attachment;
}) {
  switch (attachment._tag) {
    case "Unfurl":
      return <UnfurlCard unfurl={attachment} />;
    case "Card":
      return <LegacyCard card={attachment} />;
    case "MessageShare":
      return <MessageShare share={attachment} />;
    default:
      return <FramedBlocks attachment={attachment} />;
  }
}
