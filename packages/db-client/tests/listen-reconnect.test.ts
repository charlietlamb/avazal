import { describe, expect, test } from "bun:test";
import {
  Effect,
  Fiber,
  Ref,
  SubscriptionRef,
  TestClock,
  TestContext,
} from "effect";
import {
  DatabaseActivity,
  DatabaseActivityLive,
} from "../src/database-activity";
import { reconnectOnActivity } from "../src/reconnect-on-activity";

const run = <A>(effect: Effect.Effect<A, never, DatabaseActivity>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(DatabaseActivityLive),
      Effect.provide(TestContext.TestContext)
    )
  );

const touchDatabase = Effect.flatMap(DatabaseActivity, (activity) =>
  SubscriptionRef.update(activity, (n) => n + 1)
);

const settle = TestClock.adjust("1 day");

const lostAt = Effect.flatMap(DatabaseActivity, SubscriptionRef.get);

describe("reconnectOnActivity", () => {
  test("stays disconnected until the next query", () =>
    run(
      Effect.gen(function* () {
        const sessions = yield* Ref.make(0);
        const fiber = yield* Effect.fork(
          reconnectOnActivity(
            Ref.update(sessions, (n) => n + 1).pipe(Effect.zipRight(lostAt))
          )
        );
        yield* settle;
        expect(yield* Ref.get(sessions)).toBe(1);
        yield* touchDatabase;
        yield* settle;
        expect(yield* Ref.get(sessions)).toBe(2);
        yield* settle;
        expect(yield* Ref.get(sessions)).toBe(2);
        yield* Fiber.interrupt(fiber);
      })
    ));

  test("retries failed connects without waiting for a query", () =>
    run(
      Effect.gen(function* () {
        const attempts = yield* Ref.make(0);
        const flaky = Ref.updateAndGet(attempts, (n) => n + 1).pipe(
          Effect.flatMap((n) => (n < 3 ? Effect.fail("down") : lostAt))
        );
        const fiber = yield* Effect.fork(reconnectOnActivity(flaky));
        yield* settle;
        expect(yield* Ref.get(attempts)).toBe(3);
        yield* Fiber.interrupt(fiber);
      })
    ));

  test("a query between the loss and the wait still reconnects", () =>
    run(
      Effect.gen(function* () {
        const sessions = yield* Ref.make(0);
        const session = Effect.gen(function* () {
          const count = yield* Ref.updateAndGet(sessions, (n) => n + 1);
          const at = yield* lostAt;
          if (count === 1) {
            yield* touchDatabase;
          }
          return at;
        });
        const fiber = yield* Effect.fork(reconnectOnActivity(session));
        yield* settle;
        expect(yield* Ref.get(sessions)).toBe(2);
        yield* Fiber.interrupt(fiber);
      })
    ));
});
