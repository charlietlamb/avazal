import type { Conversation } from "@avazal/schema/chat";
import type { ScheduledMessage } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { scheduledQuery } from "@/chat/chat-queries";
import type { ScheduleBody } from "@/chat/chat-write-api";
import { useChatWrite } from "@/chat/composer/chat-write";
import { useChatDirectory } from "@/components/chat/chat-context";

const bySendAt = (left: ScheduledMessage, right: ScheduledMessage) =>
  left.sendAt.getTime() - right.sendAt.getTime();

export function useScheduled(
  conversation: Conversation,
  threadRootId: ExternalId | null
) {
  const { backend } = useChatWrite();
  const { capabilities, operations } = useChatDirectory();
  const queryClient = useQueryClient();
  const enabled =
    capabilities?.scheduleSend === true &&
    (operations === undefined || operations.schedule._tag === "Available");
  const options = scheduledQuery(
    enabled ? conversation.workspaceId : null,
    backend.scheduled
  );
  const list = useQuery(options);
  const patch = (
    update: (
      current: readonly ScheduledMessage[]
    ) => readonly ScheduledMessage[]
  ) =>
    queryClient.setQueryData(options.queryKey, (current) =>
      update(current ?? [])
    );
  const schedule = useMutation({
    mutationFn: (body: ScheduleBody) => backend.schedule(conversation.id, body),
    onSuccess: (created) =>
      patch((current) => [
        ...current.filter((item) => item.id !== created.id),
        created,
      ]),
  });
  const cancel = useMutation({
    mutationFn: (item: ScheduledMessage) =>
      backend.unschedule(item.conversationId, item.id),
    onSuccess: (_result, item) =>
      patch((current) => current.filter((entry) => entry.id !== item.id)),
  });
  return {
    enabled,
    scheduled: (list.data ?? [])
      .filter(
        (item) =>
          item.conversationId === conversation.id &&
          item.threadRootId === threadRootId
      )
      .toSorted(bySendAt),
    schedule: schedule.mutateAsync,
    cancel: cancel.mutateAsync,
    pending: schedule.isPending || cancel.isPending,
  };
}
