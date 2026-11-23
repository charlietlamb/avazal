import type { Task } from "@avazal/schema/tasks/tasks";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { toAppError } from "@/errors/app-error";
import { useCommentOnTask } from "@/tasks/api/task-comment-mutations";
import { taskCommentsQuery } from "@/tasks/api/tasks-queries";

export function useTaskComments(task: Task) {
  const { source } = useTasks("source");
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  const service = useServiceName();
  const key = {
    workspaceId,
    conversationId: source.ref.conversationId,
    fileId: source.ref.fileId,
  };
  const native = source.capabilities.comments === "native";
  const query = useInfiniteQuery({
    ...taskCommentsQuery(backend, key, task.id),
    enabled: native,
  });
  const post = useCommentOnTask(key, task.id, service);
  const pages = query.data?.pages;
  const failure =
    query.isRefetchError || query.isLoadingError
      ? toAppError(query.error)._tag
      : null;
  return {
    comments: pages
      ? {
          messages: [
            ...new Map(
              [...pages]
                .reverse()
                .flatMap((page) =>
                  page.messages.map((message) => [message.id, message] as const)
                )
            ).values(),
          ].sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime()),
          members: [
            ...new Map(
              pages.flatMap((page) =>
                page.members.map(
                  (member) => [member.externalId, member] as const
                )
              )
            ).values(),
          ],
        }
      : null,
    unavailable:
      failure === "Forbidden" ||
      failure === "Unauthorized" ||
      failure === "NotFound",
    refreshFailed: failure !== null,
    retry: () => query.refetch(),
    loading: native && query.data === undefined && !query.isError,
    hasMore: query.hasNextPage,
    continuation: pages?.at(-1)?.continuation,
    loadingMore: query.isFetchingNextPage,
    loadMoreFailed: query.isFetchNextPageError,
    loadMore: () => query.fetchNextPage(),
    post,
  };
}
