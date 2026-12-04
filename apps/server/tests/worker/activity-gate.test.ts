import { expect } from "bun:test";
import {
  DatabaseActivity,
  DatabaseActivityLive,
  queriesSoFar,
} from "@avazal/db-client/database-activity";
import { it } from "@avazal/testing/effect-test";
import {
  Duration,
  Effect,
  Ref,
  type Scope,
  SubscriptionRef,
  TestClock,
} from "effect";
import { makeActivityGate } from "../../src/worker/activity-gate";
import { INTERVALS } from "../../src/worker/intervals";

const FLOOR = Duration.hours(6);

const touchDatabase = Effect.flatMap(DatabaseActivity, (activity) =>
  SubscriptionRef.update(activity, (count) => count + 1)
);

const settle = TestClock.adjust(
  Duration.sum(INTERVALS.databaseQuiet, Duration.seconds(1))
);

const gated = <A, E>(
  body: Effect.Effect<A, E, DatabaseActivity | Scope.Scope>
) => body.pipe(Effect.provide(DatabaseActivityLive), Effect.scoped);

it.effect(
  "the first sweep runs and a sweep with no database activity since is skipped",
  () =>
    gated(
      Effect.gen(function* () {
        const gate = yield* makeActivityGate(FLOOR);
        const runs = yield* Ref.make(0);
        const sweep = gate.run(Ref.update(runs, (count) => count + 1));

        yield* sweep;
        yield* touchDatabase;
        yield* settle;
        yield* sweep;
        yield* sweep;

        expect(yield* Ref.get(runs)).toBe(1);
      })
    )
);

it.effect(
  "a sweep runs again once the database was used after the last one settled",
  () =>
    gated(
      Effect.gen(function* () {
        const gate = yield* makeActivityGate(FLOOR);
        const runs = yield* Ref.make(0);
        const sweep = gate.run(Ref.update(runs, (count) => count + 1));

        yield* sweep;
        yield* settle;
        yield* touchDatabase;
        yield* sweep;

        expect(yield* Ref.get(runs)).toBe(2);
      })
    )
);

it.effect(
  "activity caused by the sweep itself does not keep the gate open",
  () =>
    gated(
      Effect.gen(function* () {
        const gate = yield* makeActivityGate(FLOOR);
        const runs = yield* Ref.make(0);
        const sweep = gate.run(
          Ref.update(runs, (count) => count + 1).pipe(
            Effect.zipRight(touchDatabase)
          )
        );

        yield* sweep;
        yield* touchDatabase;
        yield* TestClock.adjust(Duration.seconds(5));
        yield* touchDatabase;
        yield* settle;
        yield* sweep;

        expect(yield* Ref.get(runs)).toBe(1);
        expect(yield* queriesSoFar).toBe(3);
      })
    )
);

it.effect("an idle gate still sweeps once the floor has passed", () =>
  gated(
    Effect.gen(function* () {
      const gate = yield* makeActivityGate(FLOOR);
      const runs = yield* Ref.make(0);
      const sweep = gate.run(Ref.update(runs, (count) => count + 1));

      yield* sweep;
      yield* settle;
      yield* TestClock.adjust(Duration.hours(5));
      yield* sweep;
      expect(yield* Ref.get(runs)).toBe(1);

      yield* TestClock.adjust(Duration.hours(2));
      yield* sweep;
      expect(yield* Ref.get(runs)).toBe(2);
    })
  )
);

it.effect("a failed sweep is not marked settled, so the retry runs", () =>
  gated(
    Effect.gen(function* () {
      const gate = yield* makeActivityGate(FLOOR);
      const runs = yield* Ref.make(0);
      const sweep = gate.run(
        Ref.updateAndGet(runs, (count) => count + 1).pipe(
          Effect.flatMap((count) =>
            count === 1 ? Effect.fail("down") : Effect.void
          )
        )
      );

      yield* Effect.ignore(sweep);
      yield* settle;
      yield* sweep;

      expect(yield* Ref.get(runs)).toBe(2);
    })
  )
);
