import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const path = (id: WorkItemId) => `/v1/work/items/${id}/development`;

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
