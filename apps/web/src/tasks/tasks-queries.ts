import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { queryOptions } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { INLINE_ERRORS } from "@/errors/error-policy";

const TASKS_STALE_MS = 30_000;

export interface TaskSourceKey {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
  readonly workspaceId: ChatWorkspaceId | null;
}

export const tasksKey = ({
  workspaceId,
  conversationId,
  fileId,
}: TaskSourceKey) => chatKeys.tasks(workspaceId, conversationId, fileId);

export const taskViewKey = (key: TaskSourceKey, viewId: string | null) =>
  [...tasksKey(key), "view", viewId ?? ""] as const;

export const tasksQuery = (backend: SurfacesBackend, key: TaskSourceKey) =>
  queryOptions({
    queryKey: tasksKey(key),
    queryFn: ({ signal }) =>
      backend.fetchTasks(key.conversationId, key.fileId, signal),
    staleTime: TASKS_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const taskViewQuery = (
  backend: SurfacesBackend,
  key: TaskSourceKey,
  viewId: string | null
) =>
  queryOptions({
    queryKey: taskViewKey(key, viewId),
    queryFn: ({ signal }) =>
      backend.fetchTaskView(key.conversationId, key.fileId, viewId, signal),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    meta: INLINE_ERRORS,
  });

const COMMENTS_STALE_MS = 20_000;

export const taskCommentsKey = (key: TaskSourceKey, itemId: ExternalId) =>
  [...tasksKey(key), "comments", itemId] as const;

export const taskCommentsQuery = (
  backend: SurfacesBackend,
  key: TaskSourceKey,
  itemId: ExternalId
) =>
  queryOptions({
    queryKey: taskCommentsKey(key, itemId),
    queryFn: ({ signal }) =>
      backend.fetchTaskComments(key.conversationId, key.fileId, itemId, signal),
    staleTime: COMMENTS_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });
