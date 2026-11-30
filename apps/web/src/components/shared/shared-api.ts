import type { ExternalId } from "@avazal/schema/chat/ids";
import { ResolvedRefs } from "@avazal/schema/refs/refs-api";
import { SharedCard, SharedObject } from "@avazal/schema/shared/api";
import {
  Task,
  TaskCreate,
  TaskSource,
  TaskValueUpdate,
} from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/network/api";

const SharedResolution = Schema.Union(SharedObject, SharedCard);

export const isSharedCard = Schema.is(SharedCard);

const encodeCreate = Schema.encodeSync(TaskCreate);
const encodeUpdate = Schema.encodeSync(TaskValueUpdate);

const listPath = (fileId: ExternalId) =>
  `/v1/shared/lists/${encodeURIComponent(fileId)}`;

export const fetchShared = (id: string, signal?: AbortSignal) =>
  requestJson(
    SharedResolution,
    `/v1/shared/objects/${encodeURIComponent(id)}`,
    {
      signal,
    }
  );

export const fetchSharedTasks = (fileId: ExternalId, signal?: AbortSignal) =>
  requestJson(TaskSource, `${listPath(fileId)}/tasks`, { signal });

export const createSharedTask = (fileId: ExternalId, create: TaskCreate) =>
  requestJson(
    Task,
    `${listPath(fileId)}/items`,
    jsonBody("POST", encodeCreate(create))
  );

export const updateSharedTask = (
  fileId: ExternalId,
  itemId: ExternalId,
  update: TaskValueUpdate
) =>
  requestJson(
    Task,
    `${listPath(fileId)}/items/${encodeURIComponent(itemId)}`,
    jsonBody("PATCH", encodeUpdate(update))
  );

export const issueUrl = async (url: string) => {
  const resolved = await requestJson(
    ResolvedRefs,
    "/v1/refs/resolve",
    jsonBody("POST", { urls: [url] })
  );
  return Object.values(resolved)[0]?.url ?? null;
};
