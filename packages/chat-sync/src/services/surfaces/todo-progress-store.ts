import { Database } from "@avazal/db/client";
import { workItem } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type Task,
  type TaskField,
  type TodoProgress,
  taskDone,
} from "@avazal/schema/tasks/tasks";
import { checkboxOnly } from "@avazal/schema/tasks/todo-progress";
import { and, eq, isNull, or, sql } from "drizzle-orm";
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

const cleared = {
  todoProgress: null,
  todoProgressSourceAt: null,
  todoProgressVersion: sql`${workItem.todoProgressVersion} + 1`,
};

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
          version: workItem.todoProgressVersion,
          progress: workItem.todoProgress,
          sourceAt: workItem.todoProgressSourceAt,
        })
        .from(workItem)
        .where(and(belongsTo(scope), sql`${workItem.todoProgressVersion} > 0`));
      const byId = new Map(rows.map((row) => [row.id, row]));
      const invalidated = tasks.flatMap((task) => {
        const row = byId.get(task.id);
        if (!(row?.sourceAt && task.updatedAt)) {
          return [];
        }
        const delta = task.updatedAt.getTime() - row.sourceAt.getTime();
        return delta > 0 || (delta === 0 && terminal(fields, task))
          ? [
              and(
                eq(workItem.sourceRowId, task.id),
                eq(workItem.todoProgressVersion, row.version)
              ),
            ]
          : [];
      });
      if (invalidated.length > 0) {
        const reset = await db
          .update(workItem)
          .set(cleared)
          .where(and(belongsTo(scope), or(...invalidated)))
          .returning({
            id: workItem.sourceRowId,
            version: workItem.todoProgressVersion,
          });
        for (const row of reset) {
          byId.set(row.id, { ...row, progress: null, sourceAt: null });
        }
      }
      return projectRows(fields, tasks, byId);
    });
  };

  const write = (
    scope: ProgressScope,
    itemId: ExternalId,
    sourceAt: Date,
    progress: TodoProgress | undefined,
    version: number
  ) =>
    query("write")(async () => {
      const patch = {
        todoProgress: progress ?? null,
        todoProgressSourceAt: sourceAt,
        todoProgressVersion: version + 1,
      };
      const updates = {
        set: patch,
        where: and(
          isNull(workItem.archivedAt),
          eq(workItem.todoProgressVersion, version)
        ),
      };
      const rows =
        version === 0
          ? await db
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
                set: updates.set,
                setWhere: updates.where,
              })
              .returning({ id: workItem.id })
          : await db
              .update(workItem)
              .set(updates.set)
              .where(
                and(
                  belongsTo(scope),
                  eq(workItem.sourceRowId, itemId),
                  updates.where
                )
              )
              .returning({ id: workItem.id });
      return rows.length > 0;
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
            sql`${workItem.todoProgressSourceAt} is not null`
          )
        )
    ).pipe(Effect.asVoid);

  return { project, write, clear };
});

const terminal = (fields: readonly TaskField[], task: Task) =>
  task.archived === true || taskDone(fields, task) !== false;

const projectRows = (
  fields: readonly TaskField[],
  tasks: readonly Task[],
  byId: ReadonlyMap<
    string,
    {
      version: number;
      progress: TodoProgress | null;
      sourceAt: Date | null;
    }
  >
) =>
  tasks.map((task) => {
    const row = byId.get(task.id);
    if (row === undefined) {
      return task;
    }
    const progress =
      !task.archived &&
      taskDone(fields, task) === false &&
      row.sourceAt?.getTime() === task.updatedAt?.getTime()
        ? row.progress
        : null;
    return {
      ...task,
      progressVersion: row.version,
      ...(progress === null ? {} : { progress }),
    };
  });
