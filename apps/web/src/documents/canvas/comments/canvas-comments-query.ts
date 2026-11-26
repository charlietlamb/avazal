import { queryOptions } from "@tanstack/react-query";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { polled } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";

const COMMENTS_STALE_MS = 20_000;
const COMMENTS_POLL_MS = 60_000;

/* Lives under the file's task key, so canvas activity from Slack refreshes it with the canvas. */
export const canvasCommentsKey = (key: TaskSourceKey) =>
  [...tasksKey(key), "canvas-comments"] as const;

export const canvasCommentsQuery = (
  backend: SurfacesBackend,
  key: TaskSourceKey
) =>
  queryOptions({
    queryKey: canvasCommentsKey(key),
    queryFn: async ({ signal }) =>
      (key.workspaceId === null
        ? null
        : await backend.readCanvasComments(key.workspaceId, key.fileId)) ??
      backend.fetchCanvasComments(key.conversationId, key.fileId, signal),
    ...polled(COMMENTS_STALE_MS),
    refetchInterval: COMMENTS_POLL_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });
