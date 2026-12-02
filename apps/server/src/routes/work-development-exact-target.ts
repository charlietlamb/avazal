import { member } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";
import type { CompletionTransaction } from "./work-completion-store";
import {
  hasCanonicalDevelopment,
  lockCanonicalDevelopment,
} from "./work-development-fence";
import { lockDevelopmentGrant } from "./work-development-grant";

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

export const lockExactDevelopmentTarget = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget
) => {
  const locked = await lockCanonicalDevelopment(tx, target);
  if (
    !locked ||
    locked.item.archivedAt ||
    !(await lockVerifiedMembership(tx, target))
  ) {
    return "stale";
  }
  const grant = await lockDevelopmentGrant(tx, target);
  if (
    !grant ||
    grant.githubOwnerId !== target.grantOwnerId ||
    grant.boundAt.getTime() !== target.grantBoundAtMs
  ) {
    return "stale";
  }
  if (await hasCanonicalDevelopment(tx, target)) {
    return "already-linked";
  }
  const { previous } = locked;
  if (previous?.projection) {
    return "blocked";
  }
  return (previous?.revision ?? 0) === target.expectedRevision
    ? "available"
    : "stale";
};
