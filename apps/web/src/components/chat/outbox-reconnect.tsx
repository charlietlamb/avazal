import { useDeliveryConfirmation } from "@/chat/composer/use-delivery-confirmation";
import { useResendOnReconnect } from "@/chat/composer/use-outbox-delivery";

export function OutboxReconnect() {
  useResendOnReconnect();
  useDeliveryConfirmation();
  return null;
}
