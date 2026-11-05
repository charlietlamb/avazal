import type { ComposerAttachment } from "@/chat/composer/composer-state";

export type ComposerMediaKind = "image" | "video";

export interface ComposerMediaItem {
  readonly attachment: ComposerAttachment;
  readonly kind: ComposerMediaKind;
}

/* Only types the browser can draw from a blob; anything else stays a file chip. */
const IMAGE_TYPES = new Set([
  "image/apng",
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/svg+xml",
  "image/webp",
]);

const VIDEO_TYPES = new Set([
  "video/mp4",
  "video/ogg",
  "video/quicktime",
  "video/webm",
]);

export const composerMediaKind = (
  attachment: ComposerAttachment
): ComposerMediaKind | null => {
  const { type } = attachment.file;
  if (IMAGE_TYPES.has(type)) {
    return "image";
  }
  return VIDEO_TYPES.has(type) ? "video" : null;
};

export const splitAttachments = (
  attachments: readonly ComposerAttachment[]
) => {
  const media: ComposerMediaItem[] = [];
  const files: ComposerAttachment[] = [];
  for (const attachment of attachments) {
    const kind = composerMediaKind(attachment);
    if (kind === null) {
      files.push(attachment);
    } else {
      media.push({ attachment, kind });
    }
  }
  return { files, media };
};
