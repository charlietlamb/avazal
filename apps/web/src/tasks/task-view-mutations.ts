import type { TaskView } from "@avazal/schema/tasks";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, taskViewKey } from "@/tasks/tasks-queries";

export const taskViewMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  viewId: string | null,
  run: (view: TaskView) => Promise<unknown>
) => {
  const queryKey = taskViewKey(key, viewId);
  return {
    ...optimisticMutation<TaskView>(queryClient, {
      latestWins: queryKey,
      patch: (view) => queryClient.setQueryData(queryKey, view),
      run,
      scope: () => [queryKey],
    }),
    meta: INLINE_ERRORS,
    scope: { id: `task-view:${key.fileId}:${viewId ?? ""}` },
  };
};

export function useSaveTaskView(key: TaskSourceKey, viewId: string | null) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    taskViewMutation(queryClient, key, viewId, (view) =>
      backend.saveTaskView(key.conversationId, key.fileId, viewId, view)
    )
  );
  return (view: TaskView) => mutation.mutate(view);
}
