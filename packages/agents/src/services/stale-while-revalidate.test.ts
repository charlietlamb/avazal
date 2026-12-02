import { expect, test } from "bun:test";
import { Deferred, Effect, Fiber, Ref, TestClock, TestContext } from "effect";
import { makeStaleWhileRevalidate } from "./stale-while-revalidate";

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

const KEY = "acred_capy:demo";

const source = Effect.gen(function* () {
  const calls = yield* Ref.make(0);
  const value = yield* Ref.make("first");
  const lookup = Effect.zipRight(
    Ref.update(calls, (n) => n + 1),
    Ref.get(value)
  );
  return { calls, lookup, value };
});

test("the first read waits and later reads within the window reuse it", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeStaleWhileRevalidate<string, never>(
        "30 seconds"
      );
      const { calls, lookup } = yield* source;
      const first = yield* cache.get(KEY, lookup);
      const again = yield* cache.get(KEY, lookup);
      return { first, again, calls: yield* Ref.get(calls) };
    })
  );
  expect(outcome).toEqual({ first: "first", again: "first", calls: 1 });
});

test("concurrent first reads share one lookup", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeStaleWhileRevalidate<string, never>(
        "30 seconds"
      );
      const { calls, lookup } = yield* source;
      const gate = yield* Deferred.make<void>();
      const both = yield* Effect.fork(
        Effect.all(
          [
            cache.get(KEY, Effect.zipRight(Deferred.await(gate), lookup)),
            cache.get(KEY, Effect.zipRight(Deferred.await(gate), lookup)),
          ],
          { concurrency: 2 }
        )
      );
      yield* Effect.yieldNow();
      yield* Deferred.succeed(gate, undefined);
      return { values: yield* Fiber.join(both), calls: yield* Ref.get(calls) };
    })
  );
  expect(outcome).toEqual({ values: ["first", "first"], calls: 1 });
});

test("a stale read answers at once with the last value and refreshes behind it", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeStaleWhileRevalidate<string, never>(
        "30 seconds"
      );
      const { calls, lookup, value } = yield* source;
      yield* cache.get(KEY, lookup);
      yield* Ref.set(value, "second");
      yield* TestClock.adjust("31 seconds");
      const gate = yield* Deferred.make<void>();
      const stale = yield* cache.get(
        KEY,
        Effect.zipRight(Deferred.await(gate), lookup)
      );
      yield* Deferred.succeed(gate, undefined);
      yield* Effect.yieldNow();
      const fresh = yield* cache.get(KEY, lookup);
      return { stale, fresh, calls: yield* Ref.get(calls) };
    })
  );
  expect(outcome).toEqual({ stale: "first", fresh: "second", calls: 2 });
});

test("a failed refresh keeps serving the last value and tries again next read", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeStaleWhileRevalidate<string, string>(
        "30 seconds"
      );
      const { calls, lookup, value } = yield* source;
      yield* cache.get(KEY, lookup);
      yield* TestClock.adjust("31 seconds");
      const failing = Effect.zipRight(
        Ref.update(calls, (n) => n + 1),
        Effect.fail("harness down")
      );
      const during = yield* cache.get(KEY, failing);
      yield* Effect.yieldNow();
      const after = yield* cache.get(KEY, failing);
      yield* Effect.yieldNow();
      yield* Ref.set(value, "recovered");
      yield* cache.get(KEY, lookup);
      yield* Effect.yieldNow();
      const recovered = yield* cache.get(KEY, lookup);
      return { during, after, recovered, calls: yield* Ref.get(calls) };
    })
  );
  expect(outcome).toEqual({
    during: "first",
    after: "first",
    recovered: "recovered",
    calls: 4,
  });
});

test("a first read that fails is not remembered", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeStaleWhileRevalidate<string, string>(
        "30 seconds"
      );
      const failed = yield* Effect.either(cache.get(KEY, Effect.fail("down")));
      const next = yield* cache.get(KEY, Effect.succeed("up"));
      return { failed: failed._tag, next };
    })
  );
  expect(outcome).toEqual({ failed: "Left", next: "up" });
});

test("keys are cached apart", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeStaleWhileRevalidate<string, never>(
        "30 seconds"
      );
      const demo = yield* cache.get("acred_capy:demo", Effect.succeed("demo"));
      const docs = yield* cache.get("acred_capy:docs", Effect.succeed("docs"));
      return [demo, docs];
    })
  );
  expect(outcome).toEqual(["demo", "docs"]);
});
