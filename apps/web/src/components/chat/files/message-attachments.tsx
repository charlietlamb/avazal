import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { attachmentRuns } from "@/chat/messages/attachment-runs";
import { sharedMessageUrl } from "@/chat/messages/shared-message-content";
import { AppCard } from "@/components/chat/blocks/app-card";
import {
  BlockImageGallery,
  galleryImages,
} from "@/components/chat/blocks/media/block-image-gallery";
import { UnfurlList } from "@/components/chat/blocks/unfurl-list";
import { ChatAttachment } from "@/components/chat/files/chat-attachment";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MessageAttachments({
  attachments,
  message,
}: {
  readonly attachments: readonly Attachment[];
  readonly message: ChatMessage;
}) {
  const directory = useChatDirectory();
  const runs = attachmentRuns(attachments).map((run) => {
    if (run._tag === "Unfurls") {
      return run;
    }
    const { attachment, key } = run;
    return attachment._tag === "ProviderBlocks"
      ? {
          _tag: "AppBlocks" as const,
          key,
          frame: attachment.frame ?? null,
          blocks: APP_CONTENT[attachment.provider](attachment.payload),
        }
      : { _tag: "Card" as const, attachment, key };
  });
  const images = runs.flatMap((run) =>
    run._tag === "AppBlocks" ? galleryImages(run.blocks, directory) : []
  );
  return (
    <BlockImageGallery value={images}>
      {runs.map((run) => {
        switch (run._tag) {
          case "Unfurls":
            return <UnfurlList key={run.key} unfurls={run.unfurls} />;
          case "AppBlocks":
            return (
              <AppCard blocks={run.blocks} frame={run.frame} key={run.key} />
            );
          default:
            return (
              <ChatAttachment
                attachment={run.attachment}
                key={run.key}
                message={message}
                sourceUrl={sharedMessageUrl(message, run.attachment)}
              />
            );
        }
      })}
    </BlockImageGallery>
  );
}
