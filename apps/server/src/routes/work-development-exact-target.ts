import type { CompletionTransaction } from "./work-completion-store";
import {
  type ExactDevelopmentTarget,
  hasCanonicalDevelopment,
  lockCanonicalDevelopment,
} from "./work-development-fence";
import { lockDevelopmentGrant } from "./work-development-grant";

export const lockExactDevelopmentTarget = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget
) => {
  const locked = await lockCanonicalDevelopment(tx, target);
  if (!locked || locked.item.archivedAt) {
    return "stale";
  }
  const grant = await lockDevelopmentGrant(tx, target);
  if (!grant || grant.boundAt.getTime() !== target.grantBoundAt.getTime()) {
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
