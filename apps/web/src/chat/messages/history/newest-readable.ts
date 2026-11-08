import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { isPendingId } from "@/chat/composer/outbox/outbox";

export const newestReadable = (messages: readonly ChatMessage[]) =>
  messages.findLast((message) => !isPendingId(message.id)) ?? null;
