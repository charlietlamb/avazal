import type { Conversation } from "@avazal/schema/chat/chat";
import { useQueryClient } from "@tanstack/react-query";
import {
  type OutboxEntry,
  type OutgoingMessage,
  pendingId,
} from "@/chat/composer/outbox/outbox";
import { useOutboxDelivery } from "@/chat/composer/outbox/use-outbox-delivery";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import { messagesQuery, repliesQuery } from "@/chat/data/chat-queries";

const SENDING = { _tag: "Sending" } as const;

export function useChatSend(conversation: Conversation) {
  const { backend, outbox } = useChatWrite();
  const delivery = useOutboxDelivery();
  const queryClient = useQueryClient();

  return {
    send: (message: OutgoingMessage) => {
      const entry: OutboxEntry = {
        ...message,
        seenMessageIds:
          (message.threadRootId === null
            ? queryClient.getQueryData(
                messagesQuery(conversation.workspaceId, conversation.id)
                  .queryKey
              )?.messages
            : queryClient.getQueryData(
                repliesQuery(
                  conversation.workspaceId,
                  conversation.id,
                  message.threadRootId
                ).queryKey
              )?.replies
          )?.map((copy) => copy.id) ?? [],
        id: pendingId(crypto.randomUUID()),
        createdAt: backend.now(),
        status: SENDING,
        workspaceId: conversation.workspaceId,
      };
      delivery.queue(entry);
    },
    retry: delivery.deliver,
    discard: (entry: OutboxEntry) => outbox.remove(entry.id),
  };
}
