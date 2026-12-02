import type { Database } from "@avazal/db/client";
import { githubInstallation, githubMergeFact, member } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { and, eq, lte, sql } from "drizzle-orm";
import type { CompletionTransaction } from "../routes/work-completion-store";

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

const recordedMergeKey = (identity: RecordedMergeIdentity) =>
  and(
    eq(githubMergeFact.organizationId, identity.organizationId),
    eq(githubMergeFact.installationId, identity.installationId),
    eq(githubMergeFact.repositoryId, identity.repositoryId),
    eq(githubMergeFact.baseRef, identity.baseRef),
    eq(githubMergeFact.pullRequestId, identity.pullRequestId),
    eq(githubMergeFact.mergeSha, identity.mergeSha)
  );

export const lockRecordedMergeFact = async (
  tx: CompletionTransaction,
  fact: Fact
) => {
  const [current] = await tx
    .select({ installationId: githubMergeFact.installationId })
    .from(githubMergeFact)
    .where(
      and(
        recordedMergeKey(fact),
        eq(githubMergeFact.pullRequestNumber, fact.pullRequestNumber),
        eq(githubMergeFact.mergedAt, fact.mergedAt),
        eq(githubMergeFact.receivedAt, fact.receivedAt)
      )
    )
    .for("share");
  return current !== undefined;
};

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
      .where(recordedMergeKey(identity))
      .limit(1);
    return record;
  });
