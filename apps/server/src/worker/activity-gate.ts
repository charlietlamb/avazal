import {
  DatabaseActivity,
  queriesSoFar,
} from "@avazal/db-client/database-activity";
import {
  Clock,
  Duration,
  Effect,
  FiberHandle,
  Option,
  Ref,
  Stream,
} from "effect";
import { INTERVALS } from "./intervals";

interface Baseline {
  readonly count: number;
  readonly ranAt: number;
}

export const makeActivityGate = (
  floor: Duration.Duration = INTERVALS.idleSweepFloor
) =>
  Effect.gen(function* () {
    const activity = yield* DatabaseActivity;
    const baseline = yield* Ref.make(Option.none<Baseline>());
    const settling = yield* FiberHandle.make();

    const settleAfter = (ranAt: number) =>
      FiberHandle.run(
        settling,
        activity.changes.pipe(
          Stream.debounce(INTERVALS.databaseQuiet),
          Stream.take(1),
          Stream.runForEach((count) =>
            Ref.set(baseline, Option.some({ count, ranAt }))
          )
        )
      );

    const run = <E, R>(sweep: Effect.Effect<void, E, R>) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const count = yield* queriesSoFar;
        const idle = Option.exists(
          yield* Ref.get(baseline),
          (last) =>
            last.count === count && now - last.ranAt < Duration.toMillis(floor)
        );
        if (idle) {
          return yield* Effect.logDebug("sweep skipped, database idle");
        }
        yield* sweep;
        yield* settleAfter(now);
      });

    return { run };
  });
