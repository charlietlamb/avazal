import type { DeliveryFailureView } from "@avazal/schema/mail/sending/deliverability";

export const failureLine = (failure: DeliveryFailureView) =>
  `Not delivered to ${failure.recipient}. ${failure.summary} (${failure.statusCode}).`;
