import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import { ApiError } from "@/lib/api";

const decode = Schema.decodeUnknownOption(ChatRejected);
export const connectRecovery = (error: unknown) => {
  if (!(error instanceof ApiError)) {
    return;
  }
  return Option.getOrNull(decode(error.body))?.recovery;
};
