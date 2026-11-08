import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import { CanvasChanges } from "@avazal/chat-sync/services/surfaces/canvas-changes";
import { Database } from "@avazal/db/client";
import { DocumentSync } from "@avazal/documents/sync/document-sync";
import { Effect, Layer } from "effect";

export const CanvasChangesLive = Layer.effect(
  CanvasChanges,
  Effect.gen(function* () {
    const db = yield* Database;
    const sync = yield* DocumentSync;
    return CanvasChanges.of({
      changed: ({ workspaceId, organizationId, fileId, editorId }) =>
        sync.refreshSource(workspaceId, fileId).pipe(
          Effect.zipRight(
            Effect.tryPromise(() =>
              notifyRealtime(db, organizationId, {
                _tag: "CanvasActivity",
                workspaceId,
                fileId,
                ...(editorId === undefined ? {} : { memberId: editorId }),
              })
            )
          ),
          Effect.catchAllCause((cause) =>
            Effect.logWarning("canvas change not applied", cause).pipe(
              Effect.annotateLogs({ fileId })
            )
          ),
          Effect.withSpan("CanvasChanges.changed")
        ),
    });
  })
);
