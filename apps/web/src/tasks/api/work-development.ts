import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import {
  WorkDevelopment,
  WorkDevelopmentDetail,
  WorkDevelopmentSuggestion,
} from "@avazal/schema/tasks/work-development";
import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { polled } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const path = (id: WorkItemId) => `/v1/work/items/${id}/development`;
const detail = Schema.NullOr(WorkDevelopment);
const suggestion = Schema.NullOr(WorkDevelopmentSuggestion);

export const workDevelopmentQuery = (
  id: WorkItemId,
  conversationId: ConversationId
) =>
  queryOptions({
    queryKey: ["work-development", id, conversationId] as const,
    queryFn: ({ signal }) =>
      requestJson(
        WorkDevelopmentDetail,
        `${path(id)}?${new URLSearchParams({ conversationId })}`,
        { signal }
      ),
    ...polled(10_000),
    refetchInterval: 15_000,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const linkWorkDevelopment = (
  id: WorkItemId,
  conversationId: ConversationId,
  url: string,
  expectedVersion: number | null
) =>
  requestJson(
    WorkDevelopment,
    path(id),
    jsonBody("PUT", { conversationId, url, expectedVersion })
  );

export const chooseWorkPull = (
  id: WorkItemId,
  conversationId: ConversationId,
  pullId: string,
  expectedVersion: number
) =>
  requestJson(
    WorkDevelopment,
    `${path(id)}/pull`,
    jsonBody("PUT", { conversationId, pullId, expectedVersion })
  );

export const unlinkWorkDevelopment = (
  id: WorkItemId,
  conversationId: ConversationId,
  version: number
) =>
  request(
    `${path(id)}?${new URLSearchParams({ conversationId, expectedVersion: String(version) })}`,
    { method: "DELETE" }
  );

export const suggestWorkDevelopment = (
  id: WorkItemId,
  conversationId: ConversationId
) =>
  requestJson(
    suggestion,
    `${path(id)}/suggestion`,
    jsonBody("POST", { conversationId })
  );

export const decideWorkDevelopmentSuggestion = (
  id: WorkItemId,
  conversationId: ConversationId,
  suggestionId: string,
  accept: boolean
) =>
  requestJson(
    detail,
    `${path(id)}/suggestion`,
    jsonBody("PUT", { conversationId, id: suggestionId, accept })
  );
