import type { ChatMessage } from "@avazal/schema/chat-message";
import { isPendingId } from "@/chat/composer/outbox";

export const newestReadable = (messages: readonly ChatMessage[]) =>
  messages.findLast((message) => !isPendingId(message.id)) ?? null;
