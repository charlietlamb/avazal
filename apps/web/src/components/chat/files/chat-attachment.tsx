import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { CardAttachment } from "@/chat/messages/attachment-runs";
import { LegacyCard } from "@/components/chat/blocks/legacy/legacy-card";
import { TaskPreviewCard } from "@/components/chat/blocks/task-preview-card";
import { WorkObjectCard } from "@/components/chat/blocks/work-objects/work-object-card";
import { MessageShare } from "@/components/chat/message/message-share";

export function ChatAttachment({
  attachment,
  message,
  sourceUrl,
}: {
  readonly attachment: Exclude<CardAttachment, { _tag: "ProviderBlocks" }>;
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
    case "Card":
      return (
        <LegacyCard
          card={attachment}
          sender={message.author._tag === "App" ? message.author.name : null}
        />
      );
    case "WorkObject":
      return <WorkObjectCard author={message.author} workObject={attachment} />;
    default:
      return (
        <MessageShare
          message={message}
          share={attachment}
          sourceUrl={sourceUrl}
        />
      );
  }
}
