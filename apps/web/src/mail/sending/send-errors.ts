import type { AppErrorTag } from "@/errors/app-error";
import type { ErrorMeta } from "@/errors/error-policy";

export const SEND_FAILED = "Couldn't send. Try again.";

const SEND_ERROR_TAGS: readonly AppErrorTag[] = [
  "AttachmentsTooLarge",
  "BadRequest",
  "Conflict",
  "InvalidAttachment",
  "InvalidRecipients",
  "NotFound",
  "Unknown",
];

export const SEND_ERRORS: ErrorMeta = { inlineErrors: SEND_ERROR_TAGS };

export const sendErrorsWith = (
  ...extra: readonly AppErrorTag[]
): ErrorMeta => ({ inlineErrors: [...SEND_ERROR_TAGS, ...extra] });
