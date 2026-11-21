import { describe, expect, test } from "bun:test";
import {
  type Duration,
  Effect,
  Fiber,
  Option,
  Ref,
  TestClock,
  TestContext,
} from "effect";
import { makeWake, runWhenDue } from "../src/wake";

const run = <A>(effect: Effect.Effect<A>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

const counting = (next: Option.Option<Duration.DurationInput>) =>
  Effect.gen(function* () {
    const wake = yield* makeWake;
    const passes = yield* Ref.make(0);
    const fiber = yield* Effect.fork(
      runWhenDue(wake, Ref.update(passes, (n) => n + 1).pipe(Effect.as(next)))
    );
    return { wake, passes, fiber };
  });

describe("runWhenDue", () => {
  test("stays idle until nudged when nothing is due", () =>
    run(
      Effect.gen(function* () {
        const { wake, passes, fiber } = yield* counting(Option.none());
        yield* TestClock.adjust("1 day");
        expect(yield* Ref.get(passes)).toBe(1);
        yield* wake.nudge;
        yield* TestClock.adjust("1 millis");
        expect(yield* Ref.get(passes)).toBe(2);
        yield* Fiber.interrupt(fiber);
      })
    ));

  test("runs again when the next item falls due", () =>
    run(
      Effect.gen(function* () {
        const { passes, fiber } = yield* counting(Option.some("10 seconds"));
        yield* TestClock.adjust("25 seconds");
        expect(yield* Ref.get(passes)).toBe(3);
        yield* Fiber.interrupt(fiber);
      })
    ));
});
