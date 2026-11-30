import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { chatFile, chatTaskRow } from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Array as Arr, Effect, Option, Runtime } from "effect";
import {
  type TaskRow,
  type TaskRowsChange,
  taskRowsDiff,
} from "../../domain/tasks/task-changes";
import { appendChatEvents, type WorkspaceScope } from "../chat-events";
import { keyed } from "../db/keyed";
import type { Db, Tx } from "../db/tx";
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

export interface TaskRowsWrite {
  readonly change: TaskRowsChange;
  readonly events: readonly ChatFeedEvent[];
}

export type TaskRowsPlan = (
  stored: readonly TaskRow[]
) => Option.Option<TaskRowsWrite>;

const FALLBACK_LIST_TITLE = "a list";
const CHUNK = 1000;

const inFile = (scope: WorkspaceScope, fileId: string) =>
  and(
    eq(chatTaskRow.workspaceId, scope.workspaceId),
    eq(chatTaskRow.fileId, fileId)
  );

export const loadTaskRows = (
  db: Db | Tx,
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

const sealRows = (
  sealed: typeof SealedTables.Service,
  scope: WorkspaceScope,
  fileId: string,
  rows: readonly TaskRow[]
) =>
  sealed.seal(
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

const writeTaskRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  scope: WorkspaceScope,
  fileId: string,
  plan: TaskRowsPlan,
  now: Date,
  snapshot: boolean
): Effect.Effect<void> =>
  Effect.gen(function* () {
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await advisoryXactLock(
          tx,
          `chat-task-rows:${scope.workspaceId}:${fileId}`,
          "hashtextextended"
        );
        const write = plan(await run(loadTaskRows(tx, sealed, scope, fileId)));
        if (Option.isNone(write)) {
          return;
        }
        const { removed, written } = taskRowsDiff(write.value.change);
        const sealedRows = await run(sealRows(sealed, scope, fileId, written));
        for (const chunk of Arr.chunksOf(removed, CHUNK)) {
          await tx
            .delete(chatTaskRow)
            .where(
              and(inFile(scope, fileId), inArray(chatTaskRow.itemId, chunk))
            );
        }
        for (const chunk of Arr.chunksOf(sealedRows, CHUNK)) {
          await tx
            .insert(chatTaskRow)
            .values(chunk)
            .onConflictDoUpdate({
              target: [
                chatTaskRow.workspaceId,
                chatTaskRow.fileId,
                chatTaskRow.itemId,
              ],
              set: {
                title: sql`excluded.title`,
                assigneeIds: sql`excluded.assignee_ids`,
                creatorId: sql`excluded.creator_id`,
                status: sql`excluded.status`,
                done: sql`excluded.done`,
                commentCount: sql`excluded.comment_count`,
                updatedAt: sql`excluded.updated_at`,
              },
            });
        }
        if (snapshot) {
          await tx
            .update(chatFile)
            .set({ tasksSyncedAt: now })
            .where(
              and(
                eq(chatFile.workspaceId, scope.workspaceId),
                eq(chatFile.externalId, fileId)
              )
            );
        }
        await appendChatEvents(tx, scope, write.value.events, now);
      })
    );
  });

export const replaceTaskRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  scope: WorkspaceScope,
  fileId: string,
  plan: TaskRowsPlan,
  now: Date
) => writeTaskRows(db, sealed, scope, fileId, plan, now, true);

export const patchTaskRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  scope: WorkspaceScope,
  fileId: string,
  plan: TaskRowsPlan,
  now: Date
) => writeTaskRows(db, sealed, scope, fileId, plan, now, false);

export const assignedTaskRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: string,
  memberId: string
) =>
  Effect.promise(() =>
    db
      .select()
      .from(chatTaskRow)
      .where(
        and(
          eq(chatTaskRow.workspaceId, workspaceId),
          sql`${memberId} = any(${chatTaskRow.assigneeIds})`
        )
      )
  ).pipe(Effect.flatMap((rows) => sealed.open(TaskRows, rows)));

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
