import { Outcome } from "@avazal/jobs";
import { Effect, Option } from "effect";
import { isKeyDestroyed } from "./key-defect";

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
