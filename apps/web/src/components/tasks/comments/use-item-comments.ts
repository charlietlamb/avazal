import type { ExternalId } from "@avazal/schema/chat/ids";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { toAppError } from "@/errors/app-error";
import { useCommentOnTask } from "@/tasks/api/task-comment-mutations";
import {
  type TaskSourceKey,
  taskCommentsQuery,
} from "@/tasks/api/tasks-queries";

/* One Slack comment thread on a file item: a list record, or a canvas section keyed by its root. */
export function useItemComments(
  key: TaskSourceKey,
  itemId: ExternalId,
  enabled: boolean
) {
  const backend = useSurfacesBackend();
  const service = useServiceName();
  const query = useInfiniteQuery({
    ...taskCommentsQuery(backend, key, itemId),
    enabled,
  });
  const post = useCommentOnTask(key, itemId, service);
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
    loading: enabled && query.data === undefined && !query.isError,
    hasMore: query.hasNextPage,
    continuation: pages?.at(-1)?.continuation,
    loadingMore: query.isFetchingNextPage,
    loadMoreFailed: query.isFetchNextPageError,
    loadMore: () => query.fetchNextPage(),
    post,
  };
}

export type ItemComments = ReturnType<typeof useItemComments>;
