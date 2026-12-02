import { Database } from "@avazal/db/client";
import { workItem } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type Task,
  type TaskField,
  type TodoProgress,
  taskDone,
} from "@avazal/schema/tasks/tasks";
import { checkboxOnly } from "@avazal/schema/tasks/todo-progress";
import { and, eq, isNotNull, lte, or } from "drizzle-orm";
import { Effect } from "effect";

interface ProgressScope {
  readonly organizationId: string;
  readonly sourceListId: ExternalId;
  readonly sourceProvider: "slack";
  readonly sourceWorkspaceId: string;
}

const query = tracedQuery("TodoProgress");
const belongsTo = (scope: ProgressScope) =>
  and(
    eq(workItem.organizationId, scope.organizationId),
    eq(workItem.sourceWorkspaceId, scope.sourceWorkspaceId),
    eq(workItem.sourceListId, scope.sourceListId),
    eq(workItem.sourceProvider, scope.sourceProvider)
  );

const cleared = { todoProgress: null, todoProgressSourceAt: null };

export const makeTodoProgressStore = Effect.gen(function* () {
  const db = yield* Database;
  const project = (
    scope: ProgressScope,
    fields: readonly TaskField[],
    tasks: readonly Task[]
  ) => {
    if (!checkboxOnly(fields) || tasks.length === 0) {
      return Effect.succeed(tasks);
    }
    return query("project")(async () => {
      const rows = await db
        .select({
          id: workItem.sourceRowId,
          progress: workItem.todoProgress,
          sourceAt: workItem.todoProgressSourceAt,
        })
        .from(workItem)
        .where(and(belongsTo(scope), isNotNull(workItem.todoProgress)));
      const byId = new Map(rows.map((row) => [row.id, row]));
      const completed = tasks.flatMap((task) =>
        taskDone(fields, task) === true &&
        byId.has(task.id) &&
        task.updatedAt !== null
          ? [
              and(
                eq(workItem.sourceRowId, task.id),
                lte(workItem.todoProgressSourceAt, task.updatedAt)
              ),
            ]
          : []
      );
      if (completed.length > 0) {
        await db
          .update(workItem)
          .set(cleared)
          .where(and(belongsTo(scope), or(...completed)));
      }
      return tasks.map((task) => {
        const row = byId.get(task.id);
        return !task.archived &&
          taskDone(fields, task) === false &&
          row?.progress &&
          row.sourceAt !== null &&
          row.sourceAt.getTime() === task.updatedAt?.getTime()
          ? { ...task, progress: row.progress }
          : task;
      });
    });
  };

  const write = (
    scope: ProgressScope,
    itemId: ExternalId,
    sourceAt: Date,
    progress: TodoProgress | undefined
  ) =>
    query("write")(async () => {
      const patch =
        progress === undefined
          ? cleared
          : {
              todoProgress: progress,
              todoProgressSourceAt: sourceAt,
            };
      if (progress === undefined) {
        await db
          .update(workItem)
          .set(patch)
          .where(and(belongsTo(scope), eq(workItem.sourceRowId, itemId)));
        return;
      }
      await db
        .insert(workItem)
        .values({ ...scope, sourceRowId: itemId, ...patch })
        .onConflictDoUpdate({
          target: [
            workItem.organizationId,
            workItem.sourceProvider,
            workItem.sourceWorkspaceId,
            workItem.sourceListId,
            workItem.sourceRowId,
          ],
          set: patch,
        });
    });

  const clear = (scope: ProgressScope, itemId: ExternalId) =>
    query("clear")(() =>
      db
        .update(workItem)
        .set(cleared)
        .where(
          and(
            belongsTo(scope),
            eq(workItem.sourceRowId, itemId),
            isNotNull(workItem.todoProgress)
          )
        )
    ).pipe(Effect.asVoid);

  return { project, write, clear };
});
