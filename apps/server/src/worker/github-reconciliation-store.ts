import type { Database } from "@avazal/db/client";
import { githubInstallation, workDevelopment } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { and, eq, gt, isNotNull, lt, sql } from "drizzle-orm";

const BATCH_SIZE = 20;
const linked = isNotNull(workDevelopment.projection);
const query = tracedQuery("GithubReconciliationStore");

export const githubReconciliationStore = (db: typeof Database.Service) => {
  const rows = () =>
    db
      .select({
        row: workDevelopment,
        grant: {
          id: githubInstallation.id,
          repositoryIds: githubInstallation.repositoryIds,
        },
      })
      .from(workDevelopment)
      .innerJoin(
        githubInstallation,
        and(
          eq(githubInstallation.id, workDevelopment.installationId),
          eq(githubInstallation.organizationId, workDevelopment.organizationId)
        )
      );
  return {
    scope: (
      installationId: string,
      repositoryId: string | null,
      after: WorkItemId | null
    ) =>
      query("scope")(() =>
        rows()
          .where(
            and(
              linked,
              eq(workDevelopment.installationId, installationId),
              repositoryId === null
                ? undefined
                : eq(workDevelopment.repositoryId, repositoryId),
              after === null ? undefined : gt(workDevelopment.workItemId, after)
            )
          )
          .orderBy(workDevelopment.workItemId)
          .limit(BATCH_SIZE)
      ),
    stale: (before: Date) =>
      query("stale")(() =>
        rows()
          .where(and(linked, lt(workDevelopment.observedAt, before)))
          .orderBy(workDevelopment.observedAt, workDevelopment.workItemId)
          .limit(BATCH_SIZE)
      ),
    markDeleted: (row: typeof workDevelopment.$inferSelect, branch: string) =>
      query("markDeleted")(() =>
        db
          .update(workDevelopment)
          .set({
            projection: sql`jsonb_set(${workDevelopment.projection}, '{branchesDeleted}', 'true')`,
            observedAt: sql`${workDevelopment.observedAt} + interval '1 millisecond'`,
          })
          .where(
            and(
              eq(workDevelopment.workItemId, row.workItemId),
              eq(workDevelopment.organizationId, row.organizationId),
              eq(workDevelopment.revision, row.revision),
              sql`${workDevelopment.projection}->>'kind' = 'branch'`,
              sql`${workDevelopment.projection}->>'branch' = ${branch}`,
              sql`${workDevelopment.projection}->>'branchesDeleted' = 'false'`
            )
          )
      ),
    publish: (
      row: typeof workDevelopment.$inferSelect,
      projection: WorkDevelopment,
      startedAt: Date
    ) =>
      query("publish")(() =>
        db
          .update(workDevelopment)
          .set({ projection, observedAt: startedAt })
          .where(
            and(
              eq(workDevelopment.workItemId, row.workItemId),
              eq(workDevelopment.organizationId, row.organizationId),
              eq(workDevelopment.revision, row.revision),
              eq(workDevelopment.observedAt, row.observedAt),
              lt(workDevelopment.observedAt, startedAt)
            )
          )
      ),
  };
};
