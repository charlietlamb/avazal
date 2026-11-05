import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { workspacesQuery } from "@/chat/chat-queries";
import { useChatWrite } from "@/chat/composer/chat-write";
import {
  createOutboxDelivery,
  type OutboxDelivery,
  resendOnReconnect,
} from "@/chat/composer/outbox-delivery";
import { landEntry } from "@/chat/composer/outbox-landing";
import { sendFailureStatus } from "@/chat/composer/send-failure";
import { sendThroughSession } from "@/chat/composer/session-send";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";
import { desktop } from "@/lib/desktop";

export function useOutboxDelivery(): OutboxDelivery {
  const { backend, outbox } = useChatWrite();
  const { conversations } = useChatDirectory();
  const queryClient = useQueryClient();
  const service = useServiceName();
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
      landEntry(queryClient, entry, message);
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
