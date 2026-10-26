import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import type { OutboxStatus } from "@/chat/composer/outbox";
import { MailRequestError } from "@/mail/mail-api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const decodeTagged = Schema.decodeUnknownOption(
  Schema.Struct({ _tag: Schema.String })
);
const SERVER_ERROR = 500;
const TRAILING_PERIOD = /\.$/;
const NETWORK_FAILURE = /^(Failed to fetch|Load failed|NetworkError)/;
const UNREACHABLE = "Couldn't reach Avazal";

const OUTCOME_UNKNOWN_TAG = "ChatWriteOutcomeUnknown";
const SENT_NOT_STORED = /^Sent, but not stored yet/;
const NO_RESPONSE = /did(n't| not) respond\.?$/;

export type SendFailureStatus = Extract<
  OutboxStatus,
  { readonly _tag: "Failed" | "Unconfirmed" | "Unsynced" }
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

const rejectedStatus = (reason: string): SendFailureStatus => {
  if (SENT_NOT_STORED.test(reason)) {
    return UNSYNCED;
  }
  if (NO_RESPONSE.test(reason)) {
    return UNCONFIRMED;
  }
  return { _tag: "Failed", reason: reason.replace(TRAILING_PERIOD, "") };
};

export const sendFailureStatus = (
  error: unknown,
  service: string
): SendFailureStatus => {
  if (!(error instanceof MailRequestError)) {
    return UNCONFIRMED;
  }
  const tag = Option.getOrNull(decodeTagged(error.body))?._tag;
  if (tag === OUTCOME_UNKNOWN_TAG) {
    return UNCONFIRMED;
  }
  const rejected = Option.getOrNull(decodeRejected(error.body));
  if (rejected !== null) {
    return rejectedStatus(rejected.reason);
  }
  if (error.status === 0 || error.status >= SERVER_ERROR) {
    return UNCONFIRMED;
  }
  return { _tag: "Failed", reason: failureReason(error, service) };
};

export const notSentLine = (reason: string) => `Not sent. ${reason}.`;
