import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import { MailRequestError } from "@/mail/mail-api";

const decode = Schema.decodeUnknownOption(ChatRejected);
export const connectRecovery = (error: unknown) => {
  if (!(error instanceof MailRequestError)) {
    return;
  }
  return Option.getOrNull(decode(error.body))?.recovery;
};
