import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import { MailRequestError } from "@/mail/mail-api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const TRAILING_PERIOD = /\.$/;

export const rejectionOf = (error: unknown): ChatRejected | null =>
  error instanceof MailRequestError
    ? Option.getOrNull(decodeRejected(error.body))
    : null;

export const reasonOf = (rejected: ChatRejected) =>
  rejected.reason.replace(TRAILING_PERIOD, "");

export const rejectionReason = (error: unknown): string | null => {
  const rejected = rejectionOf(error);
  return rejected === null ? null : reasonOf(rejected);
};
