import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { WorkItemDetail } from "@avazal/schema/tasks/work-detail";
import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { requestJson } from "@/lib/network/api";

export const workDetailQuery = (
  id: WorkItemId,
  conversationId: ConversationId
) =>
  queryOptions({
    queryKey: ["work-detail", id, conversationId] as const,
    queryFn: ({ signal }) =>
      requestJson(
        WorkItemDetail,
        `/v1/work/items/${id}?${new URLSearchParams({ conversationId })}`,
        { signal }
      ),
    staleTime: 10_000,
    retry: false,
    retryOnMount: false,
    refetchOnMount: (query) => query.state.status !== "error",
    refetchOnWindowFocus: (query) => query.state.status !== "error",
    refetchOnReconnect: (query) => query.state.status !== "error",
    meta: INLINE_ERRORS,
  });
