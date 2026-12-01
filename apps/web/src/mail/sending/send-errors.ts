import type { SendFailure } from "@avazal/schema/mail/sending/outbox";
import type { AppErrorTag } from "@/errors/app-error";
import type { ErrorMeta } from "@/errors/error-policy";
import { heldSendReason } from "@/mail/sending/held-send";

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

export const failureReason = (failure: SendFailure) => {
  switch (failure._tag) {
    case "Held":
      return heldSendReason(failure.reason);
    case "ReconnectRequired":
      return "Google needs you to sign in again.";
    default:
      return failure.reason;
  }
};
