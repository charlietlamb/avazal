import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import {
  createOutboxDelivery,
  type OutboxDelivery,
  resendOnReconnect,
} from "@/chat/composer/outbox/outbox-delivery";
import { useLandEntry } from "@/chat/composer/outbox/use-land-entry";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import { sendFailureStatus } from "@/chat/composer/sending/send-failure";
import { sendThroughSession } from "@/chat/composer/sending/session-send";
import { workspacesQuery } from "@/chat/data/chat-queries";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
import { desktop } from "@/lib/desktop/desktop";

export function useOutboxDelivery(): OutboxDelivery {
  const { backend, outbox } = useChatWrite();
  const { conversations } = useChatDirectory();
  const queryClient = useQueryClient();
  const service = useServiceName();
  const land = useLandEntry();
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
      land(entry, message);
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
