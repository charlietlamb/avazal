import { Outcome } from "@avazal/jobs";
import { Cause, Effect, Option, Predicate, Runtime } from "effect";

const isKeyDestroyed = (defect: unknown): boolean =>
  Predicate.isTagged(defect, "KeyDestroyed") ||
  (Runtime.isFiberFailure(defect) &&
    isKeyDestroyed(Cause.squash(defect[Runtime.FiberFailureCauseId])));

export const finishWhenScopeDestroyed = <E, R>(
  job: Effect.Effect<Outcome, E, R>
): Effect.Effect<Outcome, E, R> =>
  Effect.catchSomeDefect(job, (defect) =>
    isKeyDestroyed(defect)
      ? Option.some(
          Effect.logInfo("job dropped, its key scope is destroyed").pipe(
            Effect.as(Outcome.Done())
          )
        )
      : Option.none()
  );
