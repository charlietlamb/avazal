import type { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import type { QueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  type TaskSourceKey,
  taskCommentsKey,
  tasksKey,
} from "@/tasks/api/tasks-queries";

export const taskDeleteMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  run: (itemId: ExternalId) => Promise<void>
) => ({
  meta: INLINE_ERRORS,
  mutationFn: run,
  onSuccess: async (_saved: unknown, itemId: ExternalId) => {
    const queryKey = tasksKey(key);
    const commentsKey = taskCommentsKey(key, itemId);
    await Promise.all([
      queryClient.cancelQueries({ queryKey, exact: true }),
      queryClient.cancelQueries({ queryKey: commentsKey }),
    ]);
    queryClient.setQueryData<TaskSource>(queryKey, (source) =>
      source
        ? {
            ...source,
            tasks: source.tasks.filter((task) => task.id !== itemId),
          }
        : source
    );
    queryClient.removeQueries({ queryKey: commentsKey });
  },
});
