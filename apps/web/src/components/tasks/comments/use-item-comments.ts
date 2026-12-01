import type { ExternalId } from "@avazal/schema/chat/ids";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { useReadRecovery } from "@/lib/network/use-read-recovery";
import { useCommentOnTask } from "@/tasks/api/task-comment-mutations";
import {
  type TaskSourceKey,
  taskCommentsQuery,
} from "@/tasks/api/tasks-queries";

export function useItemComments(
  key: TaskSourceKey,
  itemId: ExternalId,
  enabled: boolean
) {
  const backend = useSurfacesBackend();
  const service = useServiceName();
  const client = useQueryClient();
  const options = taskCommentsQuery(backend, key, itemId);
  const query = useInfiniteQuery({
    ...options,
    enabled,
    retryOnMount: false,
  });
  const post = useCommentOnTask(key, itemId, service);
  const recovery = useReadRecovery(query, options.queryKey);
  const failed = query.isError && !query.isFetchNextPageError;
  const pages = recovery.accessLost ? undefined : query.data?.pages;
  const canWrite = enabled && query.isSuccess;
  const postComment: typeof post = (...args) =>
    enabled && client.getQueryState(options.queryKey)?.status === "success"
      ? post(...args)
      : Promise.resolve("rejected");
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
    unavailable: recovery.accessLost,
    refreshFailed: failed,
    retry: recovery.retry,
    retryDisabled: recovery.retryDisabled,
    retryLabel: recovery.retryLabel,
    canWrite,
    loading: enabled && query.data === undefined && !query.isError,
    hasMore: !failed && query.hasNextPage,
    continuation: failed ? undefined : pages?.at(-1)?.continuation,
    loadingMore: query.isFetchingNextPage,
    loadMoreFailed: query.isFetchNextPageError,
    loadMore: () => {
      if (!(failed || query.isFetching)) {
        return query.fetchNextPage({ cancelRefetch: false });
      }
    },
    post: postComment,
  };
}

export type ItemComments = ReturnType<typeof useItemComments>;
