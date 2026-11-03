import type { ConversationId } from "@avazal/schema/chat-ids";
import type { Attachment } from "@avazal/schema/chat-message";
import { FramedBlocks } from "@/components/chat/framed-blocks";
import { LegacyCard } from "@/components/chat/legacy-card";
import { MessageShare } from "@/components/chat/message-share";
import { TaskPreviewCard } from "@/components/chat/task-preview-card";
import { UnfurlCard } from "@/components/chat/unfurl-card";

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
