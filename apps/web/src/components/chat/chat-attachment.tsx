import type { ConversationId } from "@avazal/schema/chat-ids";
import type { Attachment, ProviderBlocks } from "@avazal/schema/chat-message";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppBlocks } from "@/components/chat/app-blocks";
import { AttachmentSource } from "@/components/chat/attachment-source";
import { ColorBarCard } from "@/components/chat/color-bar-card";
import { LegacyCard } from "@/components/chat/legacy-card";
import { MessageShare } from "@/components/chat/message-share";
import { TaskPreviewCard } from "@/components/chat/task-preview-card";
import { UnfurlCard } from "@/components/chat/unfurl-card";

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
    <ColorBarCard color={frame.color}>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {frame.source === null ? null : (
          <AttachmentSource iconUrl={frame.iconUrl} label={frame.source} />
        )}
        <AppBlocks blocks={blocks} />
      </div>
    </ColorBarCard>
  );
}

export function ChatAttachment({
  attachment,
  conversation,
  sourceUrl,
}: {
  readonly attachment: Attachment;
  readonly conversation: ConversationId;
  readonly sourceUrl?: string;
}) {
  switch (attachment._tag) {
    case "TaskPreview":
      return (
        <TaskPreviewCard conversation={conversation} preview={attachment} />
      );
    case "Unfurl":
      return <UnfurlCard unfurl={attachment} />;
    case "Card":
      return <LegacyCard card={attachment} />;
    case "MessageShare":
      return <MessageShare share={attachment} sourceUrl={sourceUrl} />;
    default:
      return <FramedBlocks attachment={attachment} />;
  }
}
