import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  type ActivityDoneKey,
  type DoneIndex,
  doneIndex,
} from "@avazal/schema/chat-saved";
import { showActionToast } from "@avazal/ui/components/toast/show-action-toast";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withDone, withoutDone } from "@/chat/activity-done-cache";
import { chatKeys } from "@/chat/chat-keys";
import { showChatFailure } from "@/chat/chat-toasts";
import { useSavedBackend } from "@/chat/saved-backend";
import { activityDoneQuery } from "@/chat/saved-queries";
import { CheckIcon } from "@/components/icons/app-icons";
import { optimisticMutation } from "@/data/mutate";

const DONE_TOAST_MS = 6000;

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
    showActionToast({
      detail: label,
      duration: DONE_TOAST_MS,
      icon: <CheckIcon />,
      id,
      onUndo: undo,
      title: "Done",
    });
  };
  return { done: doneIndex(data?.items ?? []), markDone };
}
