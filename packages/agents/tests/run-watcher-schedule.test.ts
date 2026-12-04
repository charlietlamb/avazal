import { describe, expect, test } from "bun:test";
import { RunReplies } from "@avazal/triggers/runs/run-replies";
import { RunWakeLive } from "@avazal/triggers/runs/run-wake";
import {
  Duration,
  Effect,
  Layer,
  Option,
  Ref,
  type Scope,
  TestClock,
  TestContext,
} from "effect";
import { Connections } from "../src/repositories/connections";
import { RunStore } from "../src/repositories/run-store";
import { makeRunWatcher } from "../src/services/run-watcher";

const watcherWith = (
  claims: Ref.Ref<number>,
  nextClaimable: Effect.Effect<Option.Option<Date>>
) =>
  makeRunWatcher.pipe(
    Effect.provide(
      Layer.mergeAll(
        Layer.succeed(
          RunStore,
          RunStore.of({
            claim: () => Ref.update(claims, (n) => n + 1).pipe(Effect.as([])),
            nextClaimable: () => nextClaimable,
          } as never)
        ),
        Layer.succeed(Connections, {} as never),
        Layer.succeed(RunReplies, {} as never),
        RunWakeLive
      )
    )
  );

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
  Effect.runPromise(
    effect.pipe(Effect.scoped, Effect.provide(TestContext.TestContext))
  );

describe("run watcher schedule", () => {
  test("sleeps indefinitely when no run is claimable", () =>
    run(
      Effect.gen(function* () {
        const claims = yield* Ref.make(0);
        const { tick } = yield* watcherWith(claims, Effect.succeedNone);
        expect(yield* tick).toEqual(Option.none());
        expect(yield* Ref.get(claims)).toBe(1);
      })
    ));

  test("sleeps until the earliest lease expires", () =>
    run(
      Effect.gen(function* () {
        const claims = yield* Ref.make(0);
        yield* TestClock.setTime(1000);
        const { tick } = yield* watcherWith(
          claims,
          Effect.succeed(Option.some(new Date(31_000)))
        );
        const due = yield* tick;
        expect(Option.map(due, Duration.toMillis)).toEqual(Option.some(30_000));
      })
    ));

  test("does not wait when a lease already expired", () =>
    run(
      Effect.gen(function* () {
        const claims = yield* Ref.make(0);
        yield* TestClock.setTime(5000);
        const { tick } = yield* watcherWith(
          claims,
          Effect.succeed(Option.some(new Date(0)))
        );
        const due = yield* tick;
        expect(Option.map(due, Duration.toMillis)).toEqual(Option.some(0));
      })
    ));
});
