import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatFile, chatTaskRow } from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, notInArray } from "drizzle-orm";
import { Effect } from "effect";
import type { TaskRow } from "../../domain/tasks/task-changes";
import { appendChatEvents, type WorkspaceScope } from "../chat-events";
import { keyed } from "../db/keyed";
import type { Db } from "../db/tx";
import { ChatFiles, TaskRows } from "../sealing/sealed-tables";

export interface TaskRef {
  readonly fileId: ExternalId | string;
  readonly itemId: ExternalId | string;
}

export interface TaskTitle {
  readonly fileId: string;
  readonly itemId: string;
  readonly listTitle: string;
  readonly title: string;
}

const FALLBACK_LIST_TITLE = "a list";

const inFile = (scope: WorkspaceScope, fileId: string) =>
  and(
    eq(chatTaskRow.workspaceId, scope.workspaceId),
    eq(chatTaskRow.fileId, fileId)
  );

export const loadTaskRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  scope: WorkspaceScope,
  fileId: string
): Effect.Effect<readonly TaskRow[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db.select().from(chatTaskRow).where(inFile(scope, fileId))
    );
    const opened = yield* sealed.open(TaskRows, rows);
    return opened.map(
      (row): TaskRow => ({
        itemId: row.itemId,
        title: row.title,
        assigneeIds: row.assigneeIds,
        creatorId: row.creatorId,
        status: row.status,
        done: row.done,
        commentCount: row.commentCount,
        updatedAt: row.updatedAt,
      })
    );
  });

export const replaceTaskRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  scope: WorkspaceScope,
  fileId: string,
  rows: readonly TaskRow[],
  events: readonly ChatFeedEvent[],
  now: Date
): Effect.Effect<void> =>
  Effect.gen(function* () {
    const sealedRows = yield* sealed.seal(
      TaskRows,
      rows.map((row) => ({
        workspaceId: scope.workspaceId,
        fileId,
        itemId: row.itemId,
        organizationId: scope.organizationId,
        title: row.title,
        assigneeIds: [...row.assigneeIds],
        creatorId: row.creatorId,
        status: row.status,
        done: row.done,
        commentCount: row.commentCount,
        updatedAt: row.updatedAt,
      }))
    );
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx
          .delete(chatTaskRow)
          .where(
            and(
              inFile(scope, fileId),
              notInArray(
                chatTaskRow.itemId,
                rows.length === 0 ? [""] : rows.map((row) => row.itemId)
              )
            )
          );
        for (const row of sealedRows) {
          await tx
            .insert(chatTaskRow)
            .values(row)
            .onConflictDoUpdate({
              target: [
                chatTaskRow.workspaceId,
                chatTaskRow.fileId,
                chatTaskRow.itemId,
              ],
              set: row,
            });
        }
        await tx
          .update(chatFile)
          .set({ tasksSyncedAt: now })
          .where(
            and(
              eq(chatFile.workspaceId, scope.workspaceId),
              eq(chatFile.externalId, fileId)
            )
          );
        await appendChatEvents(tx, scope, events, now);
      })
    );
  });

export const taskTitles = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: string,
  refs: readonly TaskRef[]
): Effect.Effect<readonly TaskTitle[]> =>
  Effect.gen(function* () {
    if (refs.length === 0) {
      return [];
    }
    const [rows, files] = yield* Effect.all(
      [
        Effect.promise(() =>
          db
            .select()
            .from(chatTaskRow)
            .where(
              and(
                eq(chatTaskRow.workspaceId, workspaceId),
                keyed(
                  [chatTaskRow.fileId, chatTaskRow.itemId],
                  refs.map((ref) => [ref.fileId, ref.itemId])
                )
              )
            )
        ),
        Effect.promise(() =>
          db
            .select()
            .from(chatFile)
            .where(
              and(
                eq(chatFile.workspaceId, workspaceId),
                keyed(
                  [chatFile.externalId],
                  [...new Set(refs.map((ref) => ref.fileId))].map((id) => [id])
                )
              )
            )
        ),
      ],
      { concurrency: "unbounded" }
    );
    const [openedRows, openedFiles] = yield* Effect.all(
      [sealed.open(TaskRows, rows), sealed.open(ChatFiles, files)],
      { concurrency: "unbounded" }
    );
    const listTitles = new Map(
      openedFiles.map((file) => [file.externalId, file.title ?? file.name])
    );
    return openedRows.map((row) => ({
      fileId: row.fileId,
      itemId: row.itemId,
      title: row.title,
      listTitle: listTitles.get(row.fileId) ?? FALLBACK_LIST_TITLE,
    }));
  });
