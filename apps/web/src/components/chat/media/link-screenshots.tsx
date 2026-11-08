import type { Attachment } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { screenshotLinks } from "@/chat/media/links/link-media";
import { LinkScreenshot } from "@/components/chat/media/link-screenshot";

const unfurledUrls = (attachments: readonly Attachment[]) =>
  new Set(
    attachments.flatMap((attachment) =>
      attachment._tag === "Unfurl" ? [attachment.url] : []
    )
  );

export function LinkScreenshots({
  attachments = [],
  content,
}: {
  readonly attachments?: readonly Attachment[];
  readonly content: RichText;
}) {
  return screenshotLinks(content, unfurledUrls(attachments)).map((url) => (
    <LinkScreenshot key={url} url={url} />
  ));
}
