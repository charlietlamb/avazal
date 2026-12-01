import type { ReceivedAttachment } from "@avazal/schema/mail/content/attachment";

const TILE_TYPES: ReadonlySet<string> = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface PlacedAttachment {
  readonly attachment: ReceivedAttachment;
  readonly index: number;
}

export const attachmentGroups = (
  attachments: readonly ReceivedAttachment[]
) => {
  const all = attachments.map(
    (attachment, index): PlacedAttachment => ({ attachment, index })
  );
  const isImage = ({ attachment }: PlacedAttachment) =>
    TILE_TYPES.has(attachment.contentType.toLowerCase());
  return {
    all,
    images: all.filter(isImage),
    files: all.filter((placed) => !isImage(placed)),
  };
};
