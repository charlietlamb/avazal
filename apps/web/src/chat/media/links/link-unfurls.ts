import type { Attachment } from "@avazal/schema/chat/messages/message";
import { refOf } from "@/objects/ref-queries";

const SIGN_IN_SERVICES = new Set(["accounts.google.com"]);

const isRedundantUnfurl = (attachment: Attachment) =>
  attachment._tag === "Unfurl" &&
  (refOf(attachment.url) !== null ||
    SIGN_IN_SERVICES.has(attachment.service ?? ""));

export const shownAttachments = (attachments: readonly Attachment[]) =>
  attachments.filter((attachment) => !isRedundantUnfurl(attachment));
