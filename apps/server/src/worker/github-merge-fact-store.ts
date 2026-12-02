import type { Database } from "@avazal/db/client";
import {
  githubDelivery,
  githubInstallation,
  githubMergeFact,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { and, eq, isNull, lte, notExists, sql } from "drizzle-orm";

const query = tracedQuery("GithubMergeFact");
type Identity = Pick<
  typeof githubMergeFact.$inferInsert,
  "installationId" | "repositoryId" | "pullRequestId" | "mergeSha"
>;
type Delivery = Pick<typeof githubDelivery.$inferSelect, "id" | "fence">;
type Grant = typeof githubInstallation.$inferSelect;

const eligible = (
  { installationId, repositoryId }: Identity,
  receivedAt: Date
) =>
  and(
    eq(githubInstallation.id, installationId),
    lte(githubInstallation.boundAt, receivedAt),
    sql`${githubInstallation.repositoryIds} ? ${repositoryId}`
  );

export const githubMergeFactStore = (db: typeof Database.Service) => ({
  pendingGrant: (identity: Identity, receivedAt: Date) =>
    query("pendingGrant")(async () => {
      const known = db
        .select({ installationId: githubMergeFact.installationId })
        .from(githubMergeFact)
        .where(
          and(
            eq(githubMergeFact.installationId, identity.installationId),
            eq(githubMergeFact.repositoryId, identity.repositoryId),
            eq(githubMergeFact.pullRequestId, identity.pullRequestId),
            eq(githubMergeFact.mergeSha, identity.mergeSha)
          )
        );
      const [grant] = await db
        .select()
        .from(githubInstallation)
        .where(and(eligible(identity, receivedAt), notExists(known)));
      return grant;
    }),
  record: (
    claim: Delivery,
    grant: Grant,
    fact: Omit<typeof githubMergeFact.$inferInsert, "organizationId">
  ) =>
    query("record")(() =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select({ id: githubInstallation.id })
          .from(githubInstallation)
          .where(
            and(
              eligible(fact, fact.receivedAt),
              eq(githubInstallation.organizationId, grant.organizationId),
              eq(githubInstallation.boundAt, grant.boundAt)
            )
          )
          .for("share");
        if (!current) {
          return;
        }
        const [owned] = await tx
          .select({ id: githubDelivery.id })
          .from(githubDelivery)
          .where(
            and(
              eq(githubDelivery.id, claim.id),
              eq(githubDelivery.fence, claim.fence),
              isNull(githubDelivery.reconciledAt)
            )
          )
          .for("update");
        if (owned) {
          await tx
            .insert(githubMergeFact)
            .values({ ...fact, organizationId: grant.organizationId })
            .onConflictDoNothing();
        }
      })
    ),
});
