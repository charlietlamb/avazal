import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import { MailRequestError } from "@/mail/mail-api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const TRAILING_PERIOD = /\.$/;

export const rejectionReason = (error: unknown): string | null =>
  error instanceof MailRequestError
    ? Option.getOrNull(
        Option.map(decodeRejected(error.body), (rejected) =>
          rejected.reason.replace(TRAILING_PERIOD, "")
        )
      )
    : null;
