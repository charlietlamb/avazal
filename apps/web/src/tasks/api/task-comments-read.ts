import type { ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

type CommentsBackend = Pick<
  SurfacesBackend,
  "readTaskCommentThread" | "postTaskCommentThread" | "fetchTaskComments"
>;

export const readTaskComments = (
  backend: CommentsBackend,
  key: TaskSourceKey,
  itemId: ExternalId,
  cursor?: string
) => {
  const fromServer = Effect.tryPromise({
    try: (signal) =>
      backend.fetchTaskComments(
        key.conversationId,
        key.fileId,
        itemId,
        signal,
        cursor
      ),
    catch: (error) => error,
  }).pipe(Effect.timeout("30 seconds"));
  if (key.workspaceId === null || cursor?.startsWith("comments:")) {
    return fromServer;
  }
  const workspaceId = key.workspaceId;
  return Effect.gen(function* () {
    const thread = yield* Effect.tryPromise({
      try: () =>
        backend.readTaskCommentThread(workspaceId, key.fileId, itemId, cursor),
      catch: (error) => error,
    });
    if (thread === null) {
      return yield* Effect.fail(null);
    }
    return yield* Effect.tryPromise({
      try: (signal) =>
        backend.postTaskCommentThread(
          key.conversationId,
          key.fileId,
          itemId,
          thread,
          signal
        ),
      catch: (error) => error,
    });
  }).pipe(
    Effect.timeout("30 seconds"),
    Effect.catchAll(() => fromServer)
  );
};
