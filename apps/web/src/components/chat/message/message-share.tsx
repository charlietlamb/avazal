import type {
  ChatMessage,
  MessageShare as MessageShareAttachment,
} from "@avazal/schema/chat/messages/message";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { optionalTsDate } from "@avazal/slack/mapping/ts";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppCard } from "@/components/chat/blocks/app-card";
import { ChatLink } from "@/components/chat/chat-link";
import { SharedMessageFiles } from "@/components/chat/files/shared-message-files";
import { LinkScreenshots } from "@/components/chat/media/link-screenshots";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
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
    return <AppCard blocks={blocks} />;
  }
  const content = mrkdwnToRichText(share.preview?.text ?? "Shared message");
  return (
    <>
      <MessageRef.Body>
        <RichTextView content={content} />
      </MessageRef.Body>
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
  const { conversations } = useChatDirectory();
  const conversation = conversations.get(share.conversationExternalId);
  const author = share.preview?.authorName ?? null;
  const fileIds = new Set(share.fileIds ?? []);
  const files = message.files.filter((file) => fileIds.has(file.id));
  const openable = conversation !== undefined || sourceUrl !== undefined;
  return (
    <MessageRef data-message-share="" size="timeline">
      {conversation === undefined ? null : (
        <MessageRef.Open
          render={
            <ChatLink
              to={{
                kind: "conversation",
                conversationId: conversation.id,
                threadId: null,
                messageId: share.messageId,
              }}
            />
          }
        />
      )}
      {conversation === undefined && sourceUrl !== undefined ? (
        <MessageRef.Open
          render={
            <a href={sourceUrl} rel="noreferrer" target="_blank">
              <span className="sr-only">Open in Slack</span>
            </a>
          }
        />
      ) : null}
      <MessageRef.Content>
        <MessageRef.Header
          conversation={conversation}
          inThread={share.preview?.inThread ?? false}
          openable={openable}
          sentAt={optionalTsDate(share.messageId)}
          speaker={
            author === null
              ? null
              : {
                  id: author,
                  name: author,
                  imageUrl: share.preview?.authorIconUrl ?? null,
                  emoji: null,
                  isApp: false,
                }
          }
        />
        <SharedMessageBody share={share} />
        <SharedMessageFiles files={files} message={message} />
      </MessageRef.Content>
    </MessageRef>
  );
}
