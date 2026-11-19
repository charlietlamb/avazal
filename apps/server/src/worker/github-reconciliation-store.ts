import type { Database } from "@avazal/db/client";
import {
  githubDelivery,
  githubInstallation,
  workDevelopment,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { and, eq, gt, gte, isNotNull, isNull, lt, lte, sql } from "drizzle-orm";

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
    pendingBranchDeletion: (
      row: typeof workDevelopment.$inferSelect,
      branch: string
    ) =>
      query("pendingBranchDeletion")(async () => {
        const [delivery] = await db
          .select({ receivedAt: githubDelivery.receivedAt })
          .from(githubDelivery)
          .where(
            and(
              eq(githubDelivery.event, "delete"),
              eq(githubDelivery.installationId, row.installationId),
              eq(githubDelivery.repositoryId, row.repositoryId),
              isNull(githubDelivery.reconciledAt),
              gte(githubDelivery.receivedAt, row.linkedAt),
              sql`${githubDelivery.facts}->>'deletedBranch' = ${branch}`
            )
          )
          .orderBy(githubDelivery.receivedAt)
          .limit(1);
        return delivery?.receivedAt;
      }),
    recordBranchDeletion: (
      installationId: string,
      repositoryId: string,
      branch: string,
      receivedAt: Date,
      workItemId: WorkItemId
    ) =>
      query("recordBranchDeletion")(() =>
        db
          .update(workDevelopment)
          .set({
            revision: sql`${workDevelopment.revision} + 1`,
            projection: sql`${workDevelopment.projection} || jsonb_build_object(
              'version', ${workDevelopment.revision} + 1,
              'branchAbsenceVerified', true,
              'attention', CASE
                WHEN ${workDevelopment.projection}->>'attention' = 'grant' THEN 'grant'
                ELSE 'identity'
              END
            )`,
          })
          .where(
            and(
              eq(workDevelopment.installationId, installationId),
              eq(workDevelopment.repositoryId, repositoryId),
              eq(workDevelopment.workItemId, workItemId),
              lte(workDevelopment.linkedAt, receivedAt),
              sql`${workDevelopment.projection}->>'kind' = 'branch'`,
              sql`${workDevelopment.projection}->>'branch' = ${branch}`,
              sql`${workDevelopment.projection}->>'branchAbsenceVerified' IS DISTINCT FROM 'true'`
            )
          )
      ),
    forWork: (organizationId: string, workItemId: WorkItemId) =>
      query("forWork")(async () => {
        const [target] = await rows().where(
          and(
            linked,
            eq(workDevelopment.organizationId, organizationId),
            eq(workDevelopment.workItemId, workItemId)
          )
        );
        return target;
      }),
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
          .returning({ id: workDevelopment.workItemId })
      ),
  };
};
