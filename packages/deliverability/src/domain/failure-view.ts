import type { DeliveryFailureView } from "@avazal/schema/deliverability";
import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { summaryOf } from "./bounce";
import type { DeliveryFailure } from "./records";

export const failureView = (failure: DeliveryFailure): DeliveryFailureView => ({
  recipient: failure.recipient,
  statusCode: failure.statusCode,
  class: failure.class,
  receiver: failure.receiver,
  summary: summaryOf(failure.statusCode),
  reportedAt: failure.reportedAt,
});

export const withDeliveryFailures = (
  detail: ThreadDetail,
  failures: readonly DeliveryFailure[]
): ThreadDetail => ({
  ...detail,
  messages: detail.messages.map((message) => ({
    ...message,
    deliveryFailures: failures
      .filter((failure) => failure.sentMessageId === message.id)
      .map(failureView),
  })),
});
