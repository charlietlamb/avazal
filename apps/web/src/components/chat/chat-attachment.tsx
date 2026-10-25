import type { Attachment } from "@avazal/schema/chat-message";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { AppBlocks } from "@/components/chat/app-blocks";
import { LegacyCard } from "@/components/chat/legacy-card";
import { UnfurlCard } from "@/components/chat/unfurl-card";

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
      return (
        <div className="flex gap-2.5 text-ink-secondary text-label">
          <span className="w-0.5 shrink-0 rounded-full bg-edge" />
          <span className="flex flex-col">
            {attachment.preview?.authorName ? (
              <span className="font-medium text-ink">
                {attachment.preview.authorName}
              </span>
            ) : null}
            <span>{attachment.preview?.text ?? "Shared message"}</span>
          </span>
        </div>
      );
    default:
      return (
        <AppBlocks
          blocks={APP_CONTENT[attachment.provider](attachment.payload)}
        />
      );
  }
}
