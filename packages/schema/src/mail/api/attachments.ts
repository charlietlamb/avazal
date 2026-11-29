import type { AttachmentId } from "../content/attachment";

export const ATTACHMENT_CONTENT_PATH =
  "/v1/mail/attachments/:attachmentId/content";

export const attachmentContentPath = (id: AttachmentId) =>
  ATTACHMENT_CONTENT_PATH.replace(":attachmentId", id);
