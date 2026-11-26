import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppCard } from "@/components/chat/blocks/app-card";
import { LegacyCard } from "@/components/chat/blocks/legacy/legacy-card";
import { TaskPreviewCard } from "@/components/chat/blocks/task-preview-card";
import { UnfurlCard } from "@/components/chat/blocks/unfurl-card";
import { WorkObjectCard } from "@/components/chat/blocks/work-objects/work-object-card";
import { MessageShare } from "@/components/chat/message/message-share";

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
      return (
        <LegacyCard
          card={attachment}
          sender={message.author._tag === "App" ? message.author.name : null}
        />
      );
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
      return (
        <AppCard
          blocks={APP_CONTENT[attachment.provider](attachment.payload)}
          frame={attachment.frame ?? null}
        />
      );
  }
}
