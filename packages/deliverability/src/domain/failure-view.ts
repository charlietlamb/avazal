import type { ThreadDetail } from "@avazal/schema/mail/ai";
import type { DeliveryFailureView } from "@avazal/schema/mail/sending/deliverability";
import { summaryOf } from "./bounce";
import type { DeliveryFailure } from "./dns/records";

const failureView = (failure: DeliveryFailure): DeliveryFailureView => ({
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
