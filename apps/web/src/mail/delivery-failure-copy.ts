import type { DeliveryFailureView } from "@avazal/schema/deliverability";

export const failureLine = (failure: DeliveryFailureView) =>
  `Not delivered to ${failure.recipient}. ${failure.summary} (${failure.statusCode}).`;
