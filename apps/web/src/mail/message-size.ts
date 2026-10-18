import type { Attachment } from "@avazal/schema/mail";

const KB = 1000;
const MB = KB * KB;
const PRECISE_BELOW_MB = 10;

export const fileSize = (bytes: number) => {
  if (bytes < MB) {
    return `${Math.max(1, Math.round(bytes / KB))} KB`;
  }
  const megabytes = bytes / MB;
  return megabytes < PRECISE_BELOW_MB
    ? `${megabytes.toFixed(1)} MB`
    : `${Math.round(megabytes)} MB`;
};

export const attachmentMeta = (attachment: Attachment) =>
  [fileSize(attachment.bytes), attachment.detail]
    .filter((part) => part !== undefined)
    .join(" · ");
