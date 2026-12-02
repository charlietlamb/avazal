import type { Database } from "@avazal/db/client";
import {
  githubDelivery,
  githubInstallation,
  workDevelopment,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { and, eq, gt, gte, isNotNull, isNull, lt, sql } from "drizzle-orm";
import type { CompletionTransaction } from "../routes/work-completion-store";
import { lockDevelopmentChange } from "../routes/work-development-fence";

const BATCH_SIZE = 20;
const linked = isNotNull(workDevelopment.projection);
const query = tracedQuery("GithubReconciliationStore");
const lastPoll = sql`greatest(${workDevelopment.observedAt}, ${workDevelopment.pollAttemptedAt})`;
const awaitingPoll = and(
  linked,
  sql`not exists (select 1 from jsonb_array_elements(${workDevelopment.projection}->'pulls') as pull where pull->>'id' = ${workDevelopment.projection}->>'selectedPullId' and pull->>'state' in ('merged', 'closed'))`
);

export const publishGithubObservation = async (
  tx: CompletionTransaction,
  row: typeof workDevelopment.$inferSelect,
  projection: WorkDevelopment,
  startedAt: Date
) => {
  const locked = await lockDevelopmentChange(tx, row, row, projection);
  if (!locked) {
    return { published: [] };
  }
  const published = await tx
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
    .returning({ id: workDevelopment.workItemId });
  return { published, item: locked.item };
};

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
          .where(and(awaitingPoll, lt(lastPoll, before)))
          .orderBy(lastPoll, workDevelopment.workItemId)
          .limit(BATCH_SIZE)
      ),
    oldestPoll: () =>
      query("oldestPoll")(async () => {
        const [row] = await db
          .select({
            at: sql`min(${lastPoll})`.mapWith(workDevelopment.observedAt),
          })
          .from(workDevelopment)
          .where(awaitingPoll);
        return row?.at ?? null;
      }),
    deferPoll: (row: typeof workDevelopment.$inferSelect, attemptedAt: Date) =>
      query("deferPoll")(() =>
        db
          .update(workDevelopment)
          .set({ pollAttemptedAt: attemptedAt })
          .where(
            and(
              eq(workDevelopment.workItemId, row.workItemId),
              eq(workDevelopment.organizationId, row.organizationId),
              eq(workDevelopment.revision, row.revision),
              lt(lastPoll, attemptedAt)
            )
          )
      ),
    publish: (
      row: typeof workDevelopment.$inferSelect,
      projection: WorkDevelopment,
      startedAt: Date
    ) =>
      query("publish")(() =>
        db.transaction(
          async (tx) =>
            (await publishGithubObservation(tx, row, projection, startedAt))
              .published
        )
      ),
  };
};
