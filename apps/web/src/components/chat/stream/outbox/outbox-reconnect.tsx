import { useDeliveryConfirmation } from "@/chat/composer/outbox/use-delivery-confirmation";
import { useResendOnReconnect } from "@/chat/composer/outbox/use-outbox-delivery";

export function OutboxReconnect() {
  useResendOnReconnect();
  useDeliveryConfirmation();
  return null;
}
