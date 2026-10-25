import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  notifyManager,
  type QueryClient,
  useQueryClient,
} from "@tanstack/react-query";
import { messagesQuery, repliesQuery } from "@/chat/chat-queries";
import { useChatWrite } from "@/chat/composer/chat-write";
import {
  type OutboxEntry,
  type OutgoingMessage,
  pendingId,
  settle,
  withReply,
  withStreamMessage,
} from "@/chat/composer/outbox";
import { failureReason } from "@/chat/composer/send-failure";
import { useChatDirectory } from "@/components/chat/chat-context";

const SENDING = { _tag: "Sending" } as const;
const WAITING = { _tag: "Waiting" } as const;

const land = (
  queryClient: QueryClient,
  entry: OutboxEntry,
  workspaceId: Conversation["workspaceId"],
  message: ChatMessage
) => {
  if (entry.threadRootId === null || entry.broadcast) {
    queryClient.setQueryData(
      messagesQuery(workspaceId, entry.conversationId).queryKey,
      (page) => (page === undefined ? page : withStreamMessage(page, message))
    );
  }
  if (entry.threadRootId !== null) {
    queryClient.setQueryData(
      repliesQuery(workspaceId, entry.conversationId, entry.threadRootId)
        .queryKey,
      (page) => (page === undefined ? page : withReply(page, message))
    );
  }
};

export function useChatSend(conversation: Conversation) {
  const { backend, outbox } = useChatWrite();
  const { capabilities } = useChatDirectory();
  const queryClient = useQueryClient();
  const service = capabilities?.linkOut?.label ?? "The chat service";

  const deliver = (entry: OutboxEntry) => {
    backend
      .send(entry.conversationId, {
        content: entry.content,
        broadcast: entry.broadcast,
        fileIds: entry.files.map((file) => file.fileId),
        ...(entry.threadRootId === null
          ? {}
          : { threadRootId: entry.threadRootId }),
      })
      .then(
        (message) => {
          settle(entry.id, message.id);
          land(queryClient, entry, conversation.workspaceId, message);
          notifyManager.schedule(() => outbox.remove(entry.id));
        },
        (error: unknown) => {
          if (navigator.onLine) {
            outbox.setStatus(entry.id, {
              _tag: "Failed",
              reason: failureReason(error, service),
            });
            return;
          }
          outbox.setStatus(entry.id, WAITING);
          window.addEventListener("online", () => resend(entry), {
            once: true,
          });
        }
      );
  };

  const resend = (entry: OutboxEntry) => {
    outbox.setStatus(entry.id, SENDING);
    deliver({ ...entry, status: SENDING });
  };

  return {
    send: (message: OutgoingMessage) => {
      const entry: OutboxEntry = {
        ...message,
        id: pendingId(crypto.randomUUID()),
        createdAt: new Date(),
        status: SENDING,
      };
      outbox.add(entry);
      deliver(entry);
    },
    retry: resend,
    discard: (entry: OutboxEntry) => outbox.remove(entry.id),
  };
}
