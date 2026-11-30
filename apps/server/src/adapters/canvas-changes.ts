import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import { CanvasChanges } from "@avazal/chat-sync/services/surfaces/canvas-changes";
import { Database } from "@avazal/db/client";
import { DocumentSync } from "@avazal/documents/sync/document-sync";
import { Effect, Layer } from "effect";
import {
  CanvasSnapshots,
  CanvasSnapshotsLive,
} from "../routes/shared/canvas-snapshots";

export const CanvasChangesLive = Layer.effect(
  CanvasChanges,
  Effect.gen(function* () {
    const db = yield* Database;
    const sync = yield* DocumentSync;
    const snapshots = yield* CanvasSnapshots;
    return CanvasChanges.of({
      changed: (change) =>
        sync.refreshSource(change.workspaceId, change.fileId).pipe(
          Effect.zipRight(
            Effect.tryPromise(() =>
              notifyRealtime(db, change.organizationId, {
                _tag: "CanvasActivity",
                workspaceId: change.workspaceId,
                fileId: change.fileId,
                ...(change.editorId === undefined
                  ? {}
                  : { memberId: change.editorId }),
              })
            )
          ),
          Effect.catchAllCause((cause) =>
            Effect.logWarning("canvas change not applied", cause).pipe(
              Effect.annotateLogs({ fileId: change.fileId })
            )
          ),
          Effect.zipLeft(snapshots.changed(change)),
          Effect.withSpan("CanvasChanges.changed")
        ),
    });
  })
).pipe(Layer.provide(CanvasSnapshotsLive));
