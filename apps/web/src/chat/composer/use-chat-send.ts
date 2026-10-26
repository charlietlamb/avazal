import type { Conversation } from "@avazal/schema/chat";
import { useChatWrite } from "@/chat/composer/chat-write";
import {
  type OutboxEntry,
  type OutgoingMessage,
  pendingId,
} from "@/chat/composer/outbox";
import { useOutboxDelivery } from "@/chat/composer/use-outbox-delivery";

const SENDING = { _tag: "Sending" } as const;

export function useChatSend(conversation: Conversation) {
  const { outbox } = useChatWrite();
  const delivery = useOutboxDelivery();

  return {
    send: (message: OutgoingMessage) => {
      const entry: OutboxEntry = {
        ...message,
        id: pendingId(crypto.randomUUID()),
        createdAt: new Date(),
        status: SENDING,
        workspaceId: conversation.workspaceId,
      };
      outbox.add(entry);
      delivery.deliver(entry);
    },
    retry: delivery.deliver,
    discard: (entry: OutboxEntry) => outbox.remove(entry.id),
  };
}
