import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  type ActivityDoneKey,
  type DoneIndex,
  doneIndex,
} from "@avazal/schema/chat/messages/saved";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withDone, withoutDone } from "@/chat/activity/activity-done-cache";
import { chatKeys } from "@/chat/data/chat-keys";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { activityDoneQuery } from "@/chat/saved/saved-queries";
import {
  showChatFailure,
  showDoneToast,
} from "@/components/chat/feedback/chat-toasts";
import { optimisticMutation } from "@/data/mutate";

interface DoneRequest {
  readonly done: boolean;
  readonly key: ActivityDoneKey;
}

export interface ActivityDoneState {
  readonly done: DoneIndex;
  readonly markDone: (key: ActivityDoneKey, label: string) => void;
}

const toastId = (key: ActivityDoneKey) =>
  `activity-done:${key.conversationId}:${key.messageId}`;

export function useActivityDone(
  workspaceId: ChatWorkspaceId | null
): ActivityDoneState {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const query = activityDoneQuery(workspaceId, backend);
  const { data } = useQuery(query);
  const optimistic = optimisticMutation<DoneRequest>(queryClient, {
    run: ({ done, key }) =>
      done ? backend.markActivityDone(key) : backend.undoActivityDone(key),
    scope: () => [query.queryKey, chatKeys.activity(workspaceId)],
    patch: ({ done, key }) =>
      queryClient.setQueryData(query.queryKey, (page) =>
        done ? withDone(page, key, new Date()) : withoutDone(page, key)
      ),
  });
  const mutation = useMutation({
    ...optimistic,
    onError: (error, request, snapshot) => {
      optimistic.onError(error, request, snapshot);
      showChatFailure(
        "activity-done-failed",
        request.done ? "Couldn't mark done" : "Couldn't undo"
      );
    },
  });
  const markDone = (key: ActivityDoneKey, label: string) => {
    const id = toastId(key);
    const undo = () => {
      panelToasts.dismiss(id);
      mutation.mutate({ done: false, key });
    };
    mutation.mutate({ done: true, key });
    showDoneToast({ id, label, onUndo: undo });
  };
  return { done: doneIndex(data?.items ?? []), markDone };
}
