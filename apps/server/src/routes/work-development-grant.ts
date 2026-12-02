import { githubInstallation } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";
import type { CompletionTransaction } from "./work-completion-store";

export const lockDevelopmentGrant = async (
  tx: CompletionTransaction,
  target: {
    readonly organizationId: string;
    readonly installationId: string;
    readonly repositoryId: string;
  }
) => {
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
  return grant?.repositoryIds.includes(target.repositoryId) ? grant : undefined;
};
