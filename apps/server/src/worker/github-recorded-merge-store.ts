import type { Database } from "@avazal/db/client";
import { githubInstallation, githubMergeFact, member } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { and, eq, lte, sql } from "drizzle-orm";

type Fact = typeof githubMergeFact.$inferSelect;

export type RecordedMergeIdentity = Readonly<
  Pick<
    Fact,
    | "organizationId"
    | "installationId"
    | "repositoryId"
    | "baseRef"
    | "pullRequestId"
    | "mergeSha"
  >
>;

const query = tracedQuery("GithubRecordedMerge");

export const readScopedRecordedMerge = (
  db: typeof Database.Service,
  actorUserId: string,
  identity: RecordedMergeIdentity
) =>
  query("readScoped")(async () => {
    const [record] = await db
      .select({
        fact: githubMergeFact,
        grant: {
          id: githubInstallation.id,
          boundAt: githubInstallation.boundAt,
          ownerId: githubInstallation.githubOwnerId,
        },
        membership: { id: member.id, role: member.role },
      })
      .from(githubMergeFact)
      .innerJoin(
        githubInstallation,
        and(
          eq(githubInstallation.id, githubMergeFact.installationId),
          eq(githubInstallation.organizationId, githubMergeFact.organizationId),
          lte(githubInstallation.boundAt, githubMergeFact.receivedAt),
          sql`${githubInstallation.repositoryIds} ? ${identity.repositoryId}`
        )
      )
      .innerJoin(
        member,
        and(
          eq(member.organizationId, githubMergeFact.organizationId),
          eq(member.userId, actorUserId)
        )
      )
      .where(
        and(
          eq(githubMergeFact.organizationId, identity.organizationId),
          eq(githubMergeFact.installationId, identity.installationId),
          eq(githubMergeFact.repositoryId, identity.repositoryId),
          eq(githubMergeFact.baseRef, identity.baseRef),
          eq(githubMergeFact.pullRequestId, identity.pullRequestId),
          eq(githubMergeFact.mergeSha, identity.mergeSha)
        )
      )
      .limit(1);
    return record;
  });
