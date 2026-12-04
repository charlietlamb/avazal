import type { Database } from "@avazal/db/client";
import {
  githubInstallation,
  workDevelopment,
  workDevelopmentSuggestion,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

const query = tracedQuery("WorkDevelopmentStore");
const item = (organizationId: string, workItemId: WorkItemId) =>
  and(
    eq(workDevelopment.organizationId, organizationId),
    eq(workDevelopment.workItemId, workItemId)
  );

type NewLink = Omit<
  typeof workDevelopment.$inferInsert,
  "projection" | "revision"
>;
const linkedAt = (target: NewLink) => target.linkedAt ?? target.observedAt;
type Projection = Omit<WorkDevelopment, "version">;
type Transaction = Parameters<
  Parameters<typeof Database.Service.transaction>[0]
>[0];
interface ExpectedLink {
  readonly observedAt?: Date;
  readonly revision?: number;
  readonly suggestionId?: string;
}
const matchesLink = (
  row: typeof workDevelopment.$inferSelect | undefined,
  version: number | null,
  expected: ExpectedLink | undefined
) =>
  (row?.projection?.version ?? null) === version &&
  (expected?.observedAt === undefined ||
    row?.observedAt.getTime() === expected.observedAt.getTime()) &&
  (expected?.revision === undefined ||
    (row?.revision ?? 0) === expected.revision);

const lockSuggestion = async (
  tx: Transaction,
  target: NewLink,
  generation: number,
  suggestionId: string | undefined
) => {
  if (!suggestionId) {
    return true;
  }
  const [suggestion] = await tx
    .select({ id: workDevelopmentSuggestion.id })
    .from(workDevelopmentSuggestion)
    .where(
      and(
        eq(workDevelopmentSuggestion.id, suggestionId),
        eq(workDevelopmentSuggestion.organizationId, target.organizationId),
        eq(workDevelopmentSuggestion.workItemId, target.workItemId),
        eq(workDevelopmentSuggestion.generation, generation),
        eq(workDevelopmentSuggestion.repositoryId, target.repositoryId),
        eq(workDevelopmentSuggestion.suggestedByUserId, target.linkedByUserId),
        eq(workDevelopmentSuggestion.rejected, false)
      )
    )
    .for("update");
  return suggestion !== undefined;
};

export const workDevelopmentStore = (db: typeof Database.Service) => ({
  listGrants: (organizationId: string) =>
    query("listGrants")(() =>
      db
        .select({
          id: githubInstallation.id,
          repositoryIds: githubInstallation.repositoryIds,
        })
        .from(githubInstallation)
        .where(eq(githubInstallation.organizationId, organizationId))
        .orderBy(githubInstallation.id)
    ),
  read: (organizationId: string, workItemId: WorkItemId) =>
    query("read")(async () => {
      const [row] = await db
        .select()
        .from(workDevelopment)
        .where(item(organizationId, workItemId));
      return row;
    }),
  link: (
    target: NewLink,
    projection: Projection,
    expectedVersion: number | null,
    expected?: ExpectedLink
  ) =>
    query("link")(() =>
      db.transaction(async (tx) => {
        const [grant] = await tx
          .select()
          .from(githubInstallation)
          .where(
            and(
              eq(githubInstallation.id, target.installationId),
              eq(githubInstallation.organizationId, target.organizationId)
            )
          )
          .for("share");
        if (!grant?.repositoryIds.includes(target.repositoryId)) {
          return null;
        }
        const [previous] = await tx
          .select()
          .from(workDevelopment)
          .where(item(target.organizationId, target.workItemId))
          .for("update");
        if (!matchesLink(previous, expectedVersion, expected)) {
          return null;
        }
        if (
          !(await lockSuggestion(
            tx,
            target,
            previous?.revision ?? 0,
            expected?.suggestionId
          ))
        ) {
          return null;
        }
        const version = (previous?.revision ?? 0) + 1;
        const values = {
          ...target,
          linkedAt: linkedAt(target),
          pollAttemptedAt: null,
          revision: version,
          projection: { ...projection, version },
        };
        if (previous) {
          const [updated] = await tx
            .update(workDevelopment)
            .set(values)
            .where(item(target.organizationId, target.workItemId))
            .returning();
          return updated?.projection ?? null;
        }
        const [inserted] = await tx
          .insert(workDevelopment)
          .values(values)
          .onConflictDoNothing()
          .returning();
        return inserted?.projection ?? null;
      })
    ),
  unlink: (
    organizationId: string,
    workItemId: WorkItemId,
    expectedVersion: number
  ) =>
    query("unlink")(async () => {
      const [updated] = await db
        .update(workDevelopment)
        .set({
          revision: sql`${workDevelopment.revision} + 1`,
          projection: null,
        })
        .where(
          and(
            item(organizationId, workItemId),
            eq(workDevelopment.revision, expectedVersion)
          )
        )
        .returning({ id: workDevelopment.workItemId });
      return updated !== undefined;
    }),
});

export const readVisibleDevelopment = (
  developments: ReturnType<typeof workDevelopmentStore>,
  organizationId: string,
  id: WorkItemId
) =>
  Effect.gen(function* () {
    const row = yield* developments.read(organizationId, id);
    if (!row?.projection) {
      return null;
    }
    const grants = yield* developments.listGrants(organizationId);
    const hasAccess =
      row.projection.attention !== "grant" &&
      grants.some(
        (grant) =>
          grant.id === row.installationId &&
          grant.repositoryIds.includes(row.repositoryId)
      );
    return hasAccess
      ? row.projection
      : { kind: "unavailable" as const, version: row.projection.version };
  });
