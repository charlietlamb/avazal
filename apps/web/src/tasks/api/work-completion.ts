import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import {
  WorkCompletion,
  type WorkCompletionRequest,
  WorkCompletionStatus,
} from "@avazal/schema/tasks/work-completion";
import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, requestJson } from "@/lib/network/api";

const path = (id: WorkItemId) => `/v1/work/items/${id}/completion`;
const readWorkCompletion = (
  id: WorkItemId,
  conversationId: ConversationId,
  signal?: AbortSignal
) =>
  requestJson(
    WorkCompletionStatus,
    `${path(id)}?${new URLSearchParams({ conversationId })}`,
    { signal }
  );

export const workCompletionQuery = (
  id: WorkItemId,
  conversationId: ConversationId
) =>
  queryOptions({
    queryKey: ["work-completion", id, conversationId],
    queryFn: ({ signal }) => readWorkCompletion(id, conversationId, signal),
    meta: INLINE_ERRORS,
  });

export const requestWorkCompletion = (
  id: WorkItemId,
  request: WorkCompletionRequest
) => requestJson(WorkCompletion, path(id), jsonBody("PUT", request));
