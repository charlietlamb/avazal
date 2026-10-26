import { useResendOnReconnect } from "@/chat/composer/use-outbox-delivery";

export function OutboxReconnect() {
  useResendOnReconnect();
  return null;
}
