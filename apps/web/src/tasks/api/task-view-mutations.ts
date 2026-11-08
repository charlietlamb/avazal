import type { TaskView } from "@avazal/schema/tasks/tasks";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, taskViewKey } from "@/tasks/api/tasks-queries";

const VIEW_NOT_SAVED = "Couldn't save the view";

export const taskViewMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  viewId: string,
  run: (view: TaskView) => Promise<unknown>,
  failed: (view: TaskView) => void
) => {
  const queryKey = taskViewKey(key, viewId);
  return {
    ...optimisticMutation<TaskView>(queryClient, {
      failed,
      latestWins: queryKey,
      patch: (view) => queryClient.setQueryData(queryKey, view),
      run,
      scope: () => [queryKey],
    }),
    meta: INLINE_ERRORS,
    scope: { id: `task-view:${key.fileId}:${viewId}` },
  };
};

export function useSaveTaskView(key: TaskSourceKey, viewId: string) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    taskViewMutation(
      queryClient,
      key,
      viewId,
      (view) =>
        backend.saveTaskView(key.conversationId, key.fileId, viewId, view),
      (view) =>
        showChatFailure(
          `task-view:${key.fileId}:${viewId}`,
          VIEW_NOT_SAVED,
          "",
          () => mutation.mutate(view)
        )
    )
  );
  return (view: TaskView) => mutation.mutate(view);
}
