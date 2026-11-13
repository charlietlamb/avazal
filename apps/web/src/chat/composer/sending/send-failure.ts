import type { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { OutboxStatus } from "@/chat/composer/outbox/outbox";
import { reasonOf, rejectionOf } from "@/chat/surfaces/surface-errors";
import { slackFailureLine } from "@/lib/desktop/ask-slack";
import { ApiError } from "@/lib/network/api";

const SERVER_ERROR = 500;
const NETWORK_FAILURE = /^(Failed to fetch|Load failed|NetworkError)/;
const UNREACHABLE = "Couldn't reach Avazal";

export type SendFailureStatus = Extract<
  OutboxStatus,
  { readonly _tag: "Failed" | "Reconnect" | "Unconfirmed" | "Unsynced" }
>;

export class SentNotStored extends Error {}

const UNCONFIRMED: SendFailureStatus = { _tag: "Unconfirmed" };
const UNSYNCED: SendFailureStatus = { _tag: "Unsynced" };

export const failureReason = (error: unknown, service: string) => {
  if (error instanceof TypeError && NETWORK_FAILURE.test(error.message)) {
    return UNREACHABLE;
  }
  const slack = slackFailureLine(error);
  if (slack !== null) {
    return slack;
  }
  if (!(error instanceof ApiError)) {
    return "Something went wrong";
  }
  const rejected = rejectionOf(error);
  if (rejected !== null) {
    return reasonOf(rejected);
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
  const reason = reasonOf(rejected);
  return rejected.reconnect === true
    ? { _tag: "Reconnect", reason }
    : { _tag: "Failed", reason };
};

export const sendFailureStatus = (
  error: unknown,
  service: string
): SendFailureStatus => {
  if (error instanceof SentNotStored) {
    return UNSYNCED;
  }
  if (!(error instanceof ApiError)) {
    return UNCONFIRMED;
  }
  const rejected = rejectionOf(error);
  if (rejected !== null) {
    return rejectedStatus(rejected);
  }
  if (error.status === 0 || error.status >= SERVER_ERROR) {
    return UNCONFIRMED;
  }
  return { _tag: "Failed", reason: failureReason(error, service) };
};

export const unconfirmedWrite = (error: unknown): string | null => {
  const rejected = rejectionOf(error);
  return rejected?.outcome === "unknown" || rejected?.outcome === "delivered"
    ? reasonOf(rejected)
    : null;
};

export const notSentLine = (reason: string) => `Not sent. ${reason}.`;
