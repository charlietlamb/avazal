import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { AttachmentPreview } from "@/chat/composer/attachments/attachment-preview";

interface SentPreview {
  readonly imageSize: NonNullable<ChatFile["imageSize"]>;
  readonly url: string;
}

const KEPT = 64;
const previews = new Map<string, SentPreview>();

const forget = (fileId: string) => {
  const kept = previews.get(fileId);
  previews.delete(fileId);
  if (kept?.url.startsWith("blob:")) {
    URL.revokeObjectURL(kept.url);
  }
};

export const keepSentPreview = (fileId: string, preview: AttachmentPreview) => {
  if (preview._tag !== "Image" || previews.get(fileId)?.url === preview.url) {
    return;
  }
  forget(fileId);
  previews.set(fileId, {
    url: preview.url,
    imageSize: { width: preview.width, height: preview.height },
  });
  for (const oldest of previews.keys()) {
    if (previews.size <= KEPT) {
      break;
    }
    forget(oldest);
  }
};

export const sentPreview = (fileId: string) => previews.get(fileId) ?? null;

export const dropSentPreview = forget;

export const isSentPreview = (preview: AttachmentPreview) =>
  preview._tag === "Image" &&
  [...previews.values()].some((kept) => kept.url === preview.url);
