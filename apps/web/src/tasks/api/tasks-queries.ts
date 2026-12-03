import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { Effect, Either } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { polled, STREAMED } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { readTaskComments } from "@/tasks/api/task-comments-read";

const TASKS_STALE_MS = 10_000;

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

export const taskViewKey = (key: TaskSourceKey, viewId: string) =>
  [...tasksKey(key), "view", viewId] as const;

export const tasksQuery = (backend: SurfacesBackend, key: TaskSourceKey) =>
  queryOptions({
    queryKey: tasksKey(key),
    queryFn: ({ signal }) =>
      backend.fetchTasks(key.conversationId, key.fileId, signal),
    ...polled(TASKS_STALE_MS),
    retry: false,
    meta: INLINE_ERRORS,
  });

export const taskViewQuery = (
  backend: SurfacesBackend,
  key: TaskSourceKey,
  viewId: string
) =>
  queryOptions({
    queryKey: taskViewKey(key, viewId),
    queryFn: ({ signal }) =>
      backend.fetchTaskView(key.conversationId, key.fileId, viewId, signal),
    ...STREAMED,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const taskActivityKey = (key: TaskSourceKey, itemId: ExternalId) =>
  [...tasksKey(key), "activity", itemId] as const;

export const taskActivityQuery = (
  backend: SurfacesBackend,
  key: TaskSourceKey,
  itemId: ExternalId
) =>
  infiniteQueryOptions({
    queryKey: taskActivityKey(key, itemId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) =>
      backend.fetchTodoActivity(
        key.conversationId,
        key.fileId,
        itemId,
        pageParam,
        signal
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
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
  infiniteQueryOptions({
    queryKey: taskCommentsKey(key, itemId),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ signal, pageParam }) => {
      const result = await Effect.runPromise(
        readTaskComments(backend, key, itemId, pageParam).pipe(Effect.either),
        { signal }
      );
      if (Either.isLeft(result)) {
        throw result.left;
      }
      return result.right;
    },
    getNextPageParam: (last) =>
      last.hasMore ? (last.nextCursor ?? undefined) : undefined,
    staleTime: COMMENTS_STALE_MS,
    retryOnMount: false,
    refetchOnMount: (query) => query.state.status !== "error",
    refetchOnWindowFocus: (query) => query.state.status !== "error",
    refetchOnReconnect: (query) => query.state.status !== "error",
    retry: false,
    meta: INLINE_ERRORS,
  });
