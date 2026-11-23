import type { ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

type CommentsBackend = Pick<SurfacesBackend, "readTaskCommentThread" | "postTaskCommentThread" | "fetchTaskComments">;

export const readTaskComments = (backend: CommentsBackend, key: TaskSourceKey, itemId: ExternalId, cursor?: string) =>
  Effect.tryPromise({
    try: async (signal) => {
      const fromServer = () => backend.fetchTaskComments(key.conversationId, key.fileId, itemId, signal, cursor);
      const thread = key.workspaceId === null ? null : await backend.readTaskCommentThread(key.workspaceId, key.fileId, itemId, cursor);
      return thread === null ? fromServer() : backend.postTaskCommentThread(key.conversationId, key.fileId, itemId, thread).catch(fromServer);
    },
    catch: (error) => error,
  });
