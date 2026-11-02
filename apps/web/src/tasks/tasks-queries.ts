import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { queryOptions } from "@tanstack/react-query";
import { workspaceKey } from "@/chat/chat-queries";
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
}: TaskSourceKey) =>
  [...workspaceKey(workspaceId), "tasks", conversationId, fileId] as const;

export const taskViewKey = (key: TaskSourceKey) =>
  [...tasksKey(key), "view"] as const;

export const tasksQuery = (backend: SurfacesBackend, key: TaskSourceKey) =>
  queryOptions({
    queryKey: tasksKey(key),
    queryFn: ({ signal }) =>
      backend.fetchTasks(key.conversationId, key.fileId, signal),
    staleTime: TASKS_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const taskViewQuery = (backend: SurfacesBackend, key: TaskSourceKey) =>
  queryOptions({
    queryKey: taskViewKey(key),
    queryFn: ({ signal }) =>
      backend.fetchTaskView(key.conversationId, key.fileId, signal),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    meta: INLINE_ERRORS,
  });
