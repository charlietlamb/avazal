import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import type { OutboxStatus } from "@/chat/composer/outbox";
import { MailRequestError } from "@/mail/mail-api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const SERVER_ERROR = 500;
const TRAILING_PERIOD = /\.$/;
const NETWORK_FAILURE = /^(Failed to fetch|Load failed|NetworkError)/;
const UNREACHABLE = "Couldn't reach Avazal";

export type SendFailureStatus = Extract<
  OutboxStatus,
  { readonly _tag: "Failed" | "Reconnect" | "Unconfirmed" | "Unsynced" }
>;

const UNCONFIRMED: SendFailureStatus = { _tag: "Unconfirmed" };
const UNSYNCED: SendFailureStatus = { _tag: "Unsynced" };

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

const rejectedStatus = (rejected: ChatRejected): SendFailureStatus => {
  if (rejected.outcome === "delivered") {
    return UNSYNCED;
  }
  if (rejected.outcome === "unknown") {
    return UNCONFIRMED;
  }
  const reason = rejected.reason.replace(TRAILING_PERIOD, "");
  return rejected.reconnect === true
    ? { _tag: "Reconnect", reason }
    : { _tag: "Failed", reason };
};

export const sendFailureStatus = (
  error: unknown,
  service: string
): SendFailureStatus => {
  if (!(error instanceof MailRequestError)) {
    return UNCONFIRMED;
  }
  const rejected = Option.getOrNull(decodeRejected(error.body));
  if (rejected !== null) {
    return rejectedStatus(rejected);
  }
  if (error.status === 0 || error.status >= SERVER_ERROR) {
    return UNCONFIRMED;
  }
  return { _tag: "Failed", reason: failureReason(error, service) };
};

export const unconfirmedWrite = (error: unknown): string | null => {
  if (!(error instanceof MailRequestError)) {
    return null;
  }
  const rejected = Option.getOrNull(decodeRejected(error.body));
  return rejected?.outcome === "unknown" || rejected?.outcome === "delivered"
    ? rejected.reason.replace(TRAILING_PERIOD, "")
    : null;
};

export const notSentLine = (reason: string) => `Not sent. ${reason}.`;
