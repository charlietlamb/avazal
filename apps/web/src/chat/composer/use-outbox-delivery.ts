import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  notifyManager,
  type QueryClient,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import {
  messagesQuery,
  repliesQuery,
  workspacesQuery,
} from "@/chat/chat-queries";
import { useChatWrite } from "@/chat/composer/chat-write";
import {
  type OutboxEntry,
  settle,
  withReply,
  withStreamMessage,
} from "@/chat/composer/outbox";
import {
  createOutboxDelivery,
  type OutboxDelivery,
  resendOnReconnect,
} from "@/chat/composer/outbox-delivery";
import { sendFailureStatus } from "@/chat/composer/send-failure";
import { sendThroughSession } from "@/chat/composer/session-send";
import { useChatDirectory } from "@/components/chat/chat-context";
import { desktop } from "@/lib/desktop";

export const land = (
  queryClient: QueryClient,
  entry: OutboxEntry,
  message: ChatMessage
) => {
  if (entry.threadRootId === null || entry.broadcast) {
    queryClient.setQueryData(
      messagesQuery(entry.workspaceId, entry.conversationId).queryKey,
      (page) => (page === undefined ? page : withStreamMessage(page, message))
    );
  }
  if (entry.threadRootId !== null) {
    queryClient.setQueryData(
      repliesQuery(entry.workspaceId, entry.conversationId, entry.threadRootId)
        .queryKey,
      (page) => (page === undefined ? page : withReply(page, message))
    );
  }
};

export function useOutboxDelivery(): OutboxDelivery {
  const { backend, outbox } = useChatWrite();
  const { capabilities, conversations } = useChatDirectory();
  const queryClient = useQueryClient();
  const service = capabilities?.linkOut?.label ?? "The chat service";
  return createOutboxDelivery({
    outbox,
    isOnline: () => navigator.onLine,
    now: () => new Date(),
    classify: (error) => sendFailureStatus(error, service),
    needsReconnect: () => {
      queryClient.invalidateQueries({ queryKey: workspacesQuery.queryKey });
    },
    send: sendThroughSession({
      call: desktop?.call,
      record: backend.recordSent,
      target: (entry) =>
        [...conversations.values()].find(
          (conversation) => conversation.id === entry.conversationId
        ) ?? null,
      send: (entry) =>
        backend.send(entry.conversationId, {
          content: entry.content,
          broadcast: entry.broadcast,
          fileIds: entry.files.map((file) => file.fileId),
          ...(entry.threadRootId === null
            ? {}
            : { threadRootId: entry.threadRootId }),
        }),
    }),
    landed: (entry, message) => {
      settle(entry.id, message.id);
      land(queryClient, entry, message);
      notifyManager.schedule(() => outbox.remove(entry.id));
    },
  });
}

export function useResendOnReconnect() {
  const delivery = useOutboxDelivery();
  const resend = useEffectEvent(() => delivery.resendQueued());
  useEffect(() => {
    resend();
    return resendOnReconnect(window, () => resend());
  }, []);
}
