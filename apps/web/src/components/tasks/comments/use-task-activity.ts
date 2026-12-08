import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { taskActivityQuery } from "@/tasks/api/tasks-queries";

export function useTaskActivity(task: Task) {
  const { source } = useTasks("source");
  const { workspaceId } = useChatDirectory();
  const backend = useSurfacesBackend();
  const query = useInfiniteQuery({
    ...taskActivityQuery(
      backend,
      {
        workspaceId,
        conversationId: source.ref.conversationId,
        fileId: source.ref.fileId,
      },
      task.id
    ),
    enabled: source.fields.some((field) => field.origin === "avazal"),
  });
  const fields = new Map<string, TaskField>(
    source.fields.map((field) => [field.id, field])
  );
  return {
    changes: (query.data?.pages ?? [])
      .flatMap((page) => page.entries)
      .flatMap((entry) => {
        const field = fields.get(entry.fieldId);
        return field ? [{ ...entry, field }] : [];
      }),
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (!query.isFetching) {
        return query.fetchNextPage({ cancelRefetch: false });
      }
    },
  };
}

export type TaskActivity = ReturnType<typeof useTaskActivity>;
export type TaskActivityChange = TaskActivity["changes"][number];
