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
  run: (view: TaskView) => Promise<unknown>
) => {
  const queryKey = taskViewKey(key);
  return {
    ...optimisticMutation<TaskView>(queryClient, {
      latestWins: queryKey,
      patch: (view) => queryClient.setQueryData(queryKey, view),
      run,
      scope: () => [queryKey],
    }),
    meta: INLINE_ERRORS,
    scope: { id: `task-view:${key.fileId}` },
  };
};

export function useSaveTaskView(key: TaskSourceKey) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    taskViewMutation(queryClient, key, (view) =>
      backend.saveTaskView(key.conversationId, key.fileId, view)
    )
  );
  return (view: TaskView) => mutation.mutate(view);
}
