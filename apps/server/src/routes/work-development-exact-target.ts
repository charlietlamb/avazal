import { member } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";
import type { CompletionTransaction } from "./work-completion-store";
import {
  developmentPullId,
  hasCanonicalDevelopment,
  lockCanonicalDevelopment,
} from "./work-development-fence";
import { lockDevelopmentGrant } from "./work-development-grant";
import {
  type DevelopmentProjection,
  type NewLink,
  saveDevelopmentLink,
} from "./work-development-write";

type ExactDevelopmentTarget = Parameters<typeof lockCanonicalDevelopment>[1] & {
  readonly installationId: string;
  readonly expectedRevision: number;
  readonly actorUserId: string;
  readonly membershipId: string;
  readonly membershipRole: string;
  readonly grantOwnerId: string;
  readonly grantBoundAtMs: number;
};

const lockVerifiedMembership = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget
) => {
  const [membership] = await tx
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, target.organizationId),
        eq(member.userId, target.actorUserId),
        eq(member.id, target.membershipId),
        eq(member.role, target.membershipRole)
      )
    )
    .for("share");
  return membership !== undefined;
};

const checkExactDevelopmentTarget = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget
) => {
  const locked = await lockCanonicalDevelopment(tx, target);
  if (
    !locked ||
    locked.item.archivedAt ||
    !(await lockVerifiedMembership(tx, target))
  ) {
    return "stale" as const;
  }
  const grant = await lockDevelopmentGrant(tx, target);
  if (
    !grant ||
    grant.githubOwnerId !== target.grantOwnerId ||
    grant.boundAt.getTime() !== target.grantBoundAtMs
  ) {
    return "stale" as const;
  }
  if (await hasCanonicalDevelopment(tx, target)) {
    return "already-linked" as const;
  }
  const { previous } = locked;
  if (previous?.projection) {
    return "blocked" as const;
  }
  return (previous?.revision ?? 0) === target.expectedRevision
    ? { previous }
    : ("stale" as const);
};

export const lockExactDevelopmentTarget = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget
) => {
  const result = await checkExactDevelopmentTarget(tx, target);
  return typeof result === "string" ? result : "available";
};

export const writeExactDevelopmentLink = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget,
  link: Pick<NewLink, "conversationId" | "observedAt">,
  projection: DevelopmentProjection
) => {
  if (
    projection.kind !== "pull" ||
    developmentPullId(projection) !== target.pullRequestId ||
    projection.selectedPullId !== null ||
    !projection.pulls.some(
      ({ id, state }) => id === target.pullRequestId && state === "merged"
    )
  ) {
    return "stale";
  }
  const result = await checkExactDevelopmentTarget(tx, target);
  if (typeof result === "string") {
    return result;
  }
  const saved = await saveDevelopmentLink(
    tx,
    {
      ...link,
      organizationId: target.organizationId,
      workItemId: target.workItemId,
      linkedByUserId: target.actorUserId,
      installationId: target.installationId,
      repositoryId: target.repositoryId,
    },
    projection,
    result.previous
  );
  return saved ? "linked" : "stale";
};
