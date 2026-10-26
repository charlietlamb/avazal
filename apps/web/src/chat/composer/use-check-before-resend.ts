import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { messagesQuery, repliesQuery } from "@/chat/chat-queries";
import { useChatWrite } from "@/chat/composer/chat-write";
import { hasLanded, type OutboxEntry } from "@/chat/composer/outbox";
import { useChatDirectory } from "@/components/chat/chat-context";

const refreshedCopies = async (
  queryClient: QueryClient,
  entry: OutboxEntry
): Promise<readonly ChatMessage[]> => {
  if (entry.threadRootId === null) {
    const { queryKey } = messagesQuery(entry.workspaceId, entry.conversationId);
    await queryClient.refetchQueries({ queryKey, exact: true });
    return queryClient.getQueryData(queryKey)?.messages ?? [];
  }
  const { queryKey } = repliesQuery(
    entry.workspaceId,
    entry.conversationId,
    entry.threadRootId
  );
  await queryClient.refetchQueries({ queryKey, exact: true });
  return queryClient.getQueryData(queryKey)?.replies ?? [];
};

export function useCheckBeforeResend(entry: OutboxEntry) {
  const queryClient = useQueryClient();
  const { outbox } = useChatWrite();
  const { me } = useChatDirectory();
  const [confirming, setConfirming] = useState(false);
  const check = useMutation({
    mutationFn: () => refreshedCopies(queryClient, entry),
    onSuccess: (messages) => {
      if (hasLanded(entry, messages, me)) {
        outbox.remove(entry.id);
        return;
      }
      setConfirming(true);
    },
    onError: () => setConfirming(true),
  });
  return {
    cancel: () => setConfirming(false),
    check: () => check.mutate(),
    checking: check.isPending,
    confirming,
  };
}
