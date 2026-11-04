import { Cause, Predicate, Runtime } from "effect";

const hasKeyTag =
  (tags: readonly string[]) =>
  (defect: unknown): boolean =>
    tags.some((tag) => Predicate.isTagged(defect, tag)) ||
    (Runtime.isFiberFailure(defect) &&
      hasKeyTag(tags)(Cause.squash(defect[Runtime.FiberFailureCauseId])));

export const isKeyDestroyed = hasKeyTag(["KeyDestroyed"]);

export const isKeyFailure = hasKeyTag([
  "KeyDestroyed",
  "KeyUnavailable",
  "OpenError",
]);
