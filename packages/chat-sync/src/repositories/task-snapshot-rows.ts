import type { TaskRowsChange } from "@avazal/chat/domain/tasks/task-changes";
import type { WorkspaceScope } from "@avazal/chat/repositories/chat-events";
import {
  loadTaskRows,
  replaceTaskRows,
} from "@avazal/chat/repositories/tasks/task-rows";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatFile } from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Effect } from "effect";

export const taskSnapshotRows = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const isList = (scope: WorkspaceScope, fileId: ExternalId) =>
    Effect.promise(() =>
      db
        .select({ mode: chatFile.mode })
        .from(chatFile)
        .where(
          and(
            eq(chatFile.workspaceId, scope.workspaceId),
            eq(chatFile.externalId, fileId)
          )
        )
    ).pipe(Effect.map(([file]) => file?.mode === "list"));

  const unsynced = (
    workspaceId: ChatWorkspaceId,
    fileIds: readonly ExternalId[]
  ) =>
    fileIds.length === 0
      ? Effect.succeed<readonly ExternalId[]>([])
      : Effect.promise(() =>
          db
            .select({ fileId: chatFile.externalId })
            .from(chatFile)
            .where(
              and(
                eq(chatFile.workspaceId, workspaceId),
                inArray(chatFile.externalId, [...fileIds]),
                eq(chatFile.mode, "list"),
                isNull(chatFile.deletedAt),
                isNull(chatFile.tasksSyncedAt)
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => toExternalId(row.fileId)))
        );

  const load = (scope: WorkspaceScope, fileId: ExternalId) =>
    loadTaskRows(db, sealed, scope, fileId);

  const replace = (
    scope: WorkspaceScope,
    fileId: ExternalId,
    change: TaskRowsChange,
    events: readonly ChatFeedEvent[],
    now: Date
  ) => replaceTaskRows(db, sealed, scope, fileId, change, events, now);

  return { isList, load, replace, unsynced };
});
