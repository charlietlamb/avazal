import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import { MailRequestError } from "@/mail/mail-api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const SERVER_ERROR = 500;
const TRAILING_PERIOD = /\.$/;
const NETWORK_FAILURE = /^(Failed to fetch|Load failed|NetworkError)/;
const UNREACHABLE = "Couldn't reach Avazal";

export const failureReason = (error: unknown, service: string) => {
  if (error instanceof TypeError && NETWORK_FAILURE.test(error.message)) {
    return UNREACHABLE;
  }
  if (!(error instanceof MailRequestError)) {
    return "Something went wrong";
  }
  const rejected = Option.getOrNull(decodeRejected(error.body));
  if (rejected !== null) {
    return rejected.reason.replace(TRAILING_PERIOD, "");
  }
  if (error.status === 0) {
    return UNREACHABLE;
  }
  return error.status >= SERVER_ERROR
    ? `${service} didn't respond`
    : "Something went wrong";
};

export const notSentLine = (reason: string) => `Not sent. ${reason}.`;
