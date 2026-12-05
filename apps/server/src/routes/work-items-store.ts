import type { Database } from "@avazal/db/client";
import {
  githubInstallation,
  workDevelopment,
  workItem,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { Task } from "@avazal/schema/tasks/tasks";
import type { TaskListKey } from "@avazal/schema/tasks/todo-fields";
import {
  type DevelopmentChip,
  type WorkItem,
  WorkItemId,
} from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";

const query = tracedQuery("WorkItems");
const belongsTo = (source: TaskListKey) =>
  and(
    eq(workItem.organizationId, source.organizationId),
    eq(workItem.sourceProvider, source.sourceProvider),
    eq(workItem.sourceWorkspaceId, source.sourceWorkspaceId),
    eq(workItem.sourceListId, source.sourceListId)
  );

type WorkItemRow = typeof workItem.$inferSelect;

export const mergeRule = (row: WorkItemRow) => ({
  enabled: row.mergeEnabled,
  revision: row.mergeRevision,
});

export const workOf = (
  row: WorkItemRow,
  development?: DevelopmentChip
): WorkItem => ({
  id: WorkItemId.make(row.id),
  key: `WORK-${row.keyNumber}`,
  mergeRule: mergeRule(row),
  development,
  archived: row.archivedAt !== null,
});

const chipOf = (projection: WorkDevelopment): DevelopmentChip => {
  const pull =
    projection.pulls.find(({ id }) => id === projection.selectedPullId) ??
    (projection.kind === "pull" ? projection.pulls[0] : undefined);
  return {
    kind: pull ? "pull" : "branch",
    label: pull ? `#${pull.number}` : projection.branch,
    state:
      projection.attention ||
      (projection.branchesDeleted && pull?.state !== "merged")
        ? "paused"
        : (pull?.state ?? "linked"),
  };
};

const listChips = (
  db: typeof Database.Service,
  organizationId: string,
  ids: WorkItemId[]
) =>
  query("developmentChips")(async () => {
    const rows = await db
      .select({
        id: workDevelopment.workItemId,
        projection: workDevelopment.projection,
      })
      .from(workDevelopment)
      .innerJoin(
        githubInstallation,
        and(
          eq(githubInstallation.id, workDevelopment.installationId),
          eq(githubInstallation.organizationId, workDevelopment.organizationId),
          sql`${githubInstallation.repositoryIds} ? ${workDevelopment.repositoryId}`
        )
      )
      .where(
        and(
          eq(workDevelopment.organizationId, organizationId),
          inArray(workDevelopment.workItemId, ids)
        )
      );
    return new Map(
      rows.flatMap(({ id, projection }) =>
        projection && projection.attention !== "grant"
          ? [[id, chipOf(projection)] as const]
          : []
      )
    );
  });

export const workItemsStore = (db: typeof Database.Service) => ({
  attach: (source: TaskListKey, tasks: readonly Task[]) => {
    if (tasks.length === 0) {
      return Effect.succeed(tasks);
    }
    const rowIds = [...new Set(tasks.map((task) => task.id))];
    const filter = and(
      belongsTo(source),
      inArray(workItem.sourceRowId, rowIds)
    );
    return query("attach")(() =>
      db.transaction(async (tx) => {
        const rows = await tx.select().from(workItem).where(filter);
        const found = new Set(rows.map((row) => row.sourceRowId));
        const missing = rowIds.filter((id) => !found.has(id)).sort();
        if (missing.length > 0) {
          await tx
            .insert(workItem)
            .values(
              missing.map((sourceRowId) => ({
                ...source,
                sourceRowId,
              }))
            )
            .onConflictDoNothing();
          return tx.select().from(workItem).where(filter);
        }
        return rows;
      })
    ).pipe(
      Effect.flatMap((rows) =>
        Effect.map(
          listChips(
            db,
            source.organizationId,
            rows.map(({ id }) => WorkItemId.make(id))
          ),
          (chips) => {
            const byRow = new Map(rows.map((row) => [row.sourceRowId, row]));
            return tasks.map((task) => {
              const row = byRow.get(task.id);
              if (row === undefined) {
                return task;
              }
              return {
                ...task,
                work: workOf(row, chips.get(WorkItemId.make(row.id))),
              };
            });
          }
        )
      )
    );
  },
  find: (organizationId: string, id: WorkItemId) =>
    query("find")(async () => {
      const [row] = await db
        .select()
        .from(workItem)
        .where(
          and(eq(workItem.organizationId, organizationId), eq(workItem.id, id))
        );
      return row;
    }),
  setMergeRule: (
    organizationId: string,
    id: WorkItemId,
    actorId: string,
    enabled: boolean
  ) =>
    Effect.flatMap(Clock.currentTimeMillis, (now) =>
      query("setMergeRule")(async () => {
        const [row] = await db
          .update(workItem)
          .set({
            mergeEnabled: enabled,
            mergeActorId: sql`case when ${workItem.mergeEnabled} = ${enabled}
            then ${workItem.mergeActorId} else ${actorId} end`,
            mergeEnabledAt: enabled
              ? sql`coalesce(${workItem.mergeEnabledAt}, ${new Date(now).toISOString()}::timestamptz)`
              : null,
            mergeBaseline: enabled ? workItem.mergeBaseline : null,
            mergeRevision: sql`${workItem.mergeRevision} +
            case when ${workItem.mergeEnabled} = ${enabled} then 0 else 1 end`,
          })
          .where(
            and(
              eq(workItem.organizationId, organizationId),
              eq(workItem.id, id)
            )
          )
          .returning();
        return row === undefined ? undefined : mergeRule(row);
      })
    ),
  setArchived: (organizationId: string, id: WorkItemId, archived: boolean) =>
    Effect.flatMap(Clock.currentTimeMillis, (now) =>
      query("setArchived")(async () => {
        const [row] = await db
          .update(workItem)
          .set({
            ...(archived
              ? {
                  todoProgress: null,
                  todoProgressSourceAt: null,
                  todoProgressVersion: sql`${workItem.todoProgressVersion} + 1`,
                }
              : {}),
            archivedAt: archived
              ? sql`coalesce(${workItem.archivedAt}, ${new Date(now).toISOString()}::timestamptz)`
              : null,
          })
          .where(
            and(
              eq(workItem.organizationId, organizationId),
              eq(workItem.id, id)
            )
          )
          .returning({ archivedAt: workItem.archivedAt });
        return row === undefined ? undefined : row.archivedAt !== null;
      })
    ),
});
