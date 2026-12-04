import { describe, expect, test } from "bun:test";
import { Effect, Either, Layer, TestClock, TestContext } from "effect";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { IntakeRate, IntakeRateLive } from "../../src/intake/intake-rate";

const run = <A, E>(body: Effect.Effect<A, E, IntakeRate>) =>
  Effect.runPromise(
    body.pipe(
      Effect.provide(IntakeRateLive.pipe(Layer.provide(IntakeLimitsLive))),
      Effect.provide(TestContext.TestContext)
    )
  );

const take = (org: string, events: number) =>
  Effect.flatMap(IntakeRate, (rate) => Effect.either(rate.take(org, events)));

describe("intake rate", () => {
  test("an org bursts to 500 events, then refills at 20 a second", () =>
    run(
      Effect.gen(function* () {
        expect(Either.isRight(yield* take("org_a", 500))).toBe(true);
        const limited = yield* take("org_a", 1);
        expect(Either.getLeft(limited).pipe((left) => left)).toEqual(
          expect.objectContaining({
            value: expect.objectContaining({ retryAfterSeconds: 1 }),
          })
        );
        expect(Either.isRight(yield* take("org_b", 500))).toBe(true);
        yield* TestClock.adjust("1 second");
        expect(Either.isRight(yield* take("org_a", 20))).toBe(true);
        expect(Either.isLeft(yield* take("org_a", 1))).toBe(true);
        yield* TestClock.adjust("25 seconds");
        expect(Either.isRight(yield* take("org_a", 500))).toBe(true);
      })
    ));

  test("a refused call takes no tokens and names its wait", () =>
    run(
      Effect.gen(function* () {
        yield* take("org_c", 490);
        const refused = yield* take("org_c", 100);
        expect(
          Either.isLeft(refused) ? refused.left.retryAfterSeconds : 0
        ).toBe(5);
        expect(Either.isRight(yield* take("org_c", 10))).toBe(true);
      })
    ));
});
