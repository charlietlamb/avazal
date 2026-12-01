import { taskChanges, taskRowOf } from "@avazal/chat/domain/tasks/task-changes";
import { loadMembers } from "@avazal/chat/repositories/hydrate/hydrate";
import { TaskRows } from "@avazal/chat/repositories/sealing/sealed-tables";
import {
  loadTaskRows,
  patchTaskRows,
} from "@avazal/chat/repositories/tasks/task-rows";
import { chatFile, chatTaskRow } from "@avazal/db/schema";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Clock, Effect, Option } from "effect";
import { type PlaceStore, traced } from "./place-store";
import type { SharedPlace } from "./place-types";

export const makePlaceTasks = ({ db, sealed }: PlaceStore) => {
  const scopeOf = (place: SharedPlace) => ({
    organizationId: place.organizationId,
    workspaceId: place.workspaceId,
  });

  const itemTitle = (place: SharedPlace, fileId: ExternalId, itemId: string) =>
    traced("item")(() =>
      db
        .select({
          workspaceId: chatTaskRow.workspaceId,
          fileId: chatTaskRow.fileId,
          itemId: chatTaskRow.itemId,
          title: chatTaskRow.title,
        })
        .from(chatTaskRow)
        .where(
          and(
            eq(chatTaskRow.workspaceId, place.workspaceId),
            eq(chatTaskRow.fileId, fileId),
            eq(chatTaskRow.itemId, itemId)
          )
        )
    ).pipe(
      Effect.flatMap((rows) => sealed.open(TaskRows, rows)),
      Effect.map((rows) => Option.fromNullable(rows[0]?.title))
    );

  const syncedAt = (place: SharedPlace) =>
    traced("syncedAt")(() =>
      db
        .select({ tasksSyncedAt: chatFile.tasksSyncedAt })
        .from(chatFile)
        .where(
          and(
            eq(chatFile.workspaceId, place.workspaceId),
            eq(chatFile.externalId, place.fileId)
          )
        )
    ).pipe(Effect.map(([file]) => Option.fromNullable(file?.tasksSyncedAt)));

  const storeTask = (
    place: SharedPlace,
    task: Task,
    fields: readonly TaskField[],
    actorId: string | null
  ) =>
    Effect.flatMap(Clock.currentTimeMillis, (millis) =>
      patchTaskRows(
        db,
        sealed,
        scopeOf(place),
        place.fileId,
        (before) => {
          if (!Arr.isNonEmptyReadonlyArray(before)) {
            return Option.none();
          }
          const previous = before.find((row) => row.itemId === task.id);
          const row = taskRowOf(
            {
              ...task,
              comments: task.comments ?? previous?.commentCount ?? null,
            },
            fields
          );
          return Option.some({
            change: {
              before: previous === undefined ? [] : [previous],
              after: [row],
            },
            events: taskChanges(place.fileId, before, [row], actorId),
          });
        },
        new Date(millis)
      )
    ).pipe(Effect.withSpan("SharedPlaces.storeTask"));

  const syncedRows = (place: SharedPlace) =>
    Effect.gen(function* () {
      const [rows, synced] = yield* Effect.all(
        [
          loadTaskRows(db, sealed, scopeOf(place), place.fileId),
          syncedAt(place),
        ],
        { concurrency: "unbounded" }
      );
      const members = yield* loadMembers(
        db,
        sealed,
        place.workspaceId,
        rows.flatMap((row) =>
          row.creatorId === null
            ? row.assigneeIds
            : [...row.assigneeIds, row.creatorId]
        )
      );
      return { rows, members, syncedAt: synced };
    }).pipe(Effect.withSpan("SharedPlaces.syncedRows"));

  return { itemTitle, storeTask, syncedRows };
};
