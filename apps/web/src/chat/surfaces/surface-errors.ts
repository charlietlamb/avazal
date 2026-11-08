import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { apiErrorBody } from "@/lib/network/api";

const TRAILING_PERIOD = /\.$/;

export const rejectionOf = apiErrorBody(ChatRejected);

export const reasonOf = (rejected: ChatRejected) =>
  rejected.reason.replace(TRAILING_PERIOD, "");

export const rejectionReason = (error: unknown): string | null => {
  const rejected = rejectionOf(error);
  return rejected === null ? null : reasonOf(rejected);
};
