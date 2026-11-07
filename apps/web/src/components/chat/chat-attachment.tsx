import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { FramedBlocks } from "@/components/chat/framed-blocks";
import { LegacyCard } from "@/components/chat/legacy-card";
import { MessageShare } from "@/components/chat/message-share";
import { TaskPreviewCard } from "@/components/chat/task-preview-card";
import { UnfurlCard } from "@/components/chat/unfurl-card";
import { WorkObjectCard } from "@/components/chat/work-object-card";

export function ChatAttachment({
  attachment,
  message,
  sourceUrl,
}: {
  readonly attachment: Attachment;
  readonly message: ChatMessage;
  readonly sourceUrl?: string;
}) {
  switch (attachment._tag) {
    case "TaskPreview":
      return (
        <TaskPreviewCard
          conversation={message.conversationId}
          preview={attachment}
        />
      );
    case "Unfurl":
      return <UnfurlCard unfurl={attachment} />;
    case "Card":
      return <LegacyCard card={attachment} />;
    case "WorkObject":
      return <WorkObjectCard author={message.author} workObject={attachment} />;
    case "MessageShare":
      return (
        <MessageShare
          message={message}
          share={attachment}
          sourceUrl={sourceUrl}
        />
      );
    default:
      return <FramedBlocks attachment={attachment} />;
  }
}
