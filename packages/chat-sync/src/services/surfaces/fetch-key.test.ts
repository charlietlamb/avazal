import { expect, test } from "bun:test";
import { Cache, Duration, Effect, Exit, Fiber } from "effect";
import { sharedGet } from "./fetch-key";

test("a shared read survives the caller that started it being interrupted", async () => {
  const outcome = await Effect.runPromise(
    Effect.gen(function* () {
      let reads = 0;
      const cache = yield* Cache.make({
        capacity: 1,
        lookup: (_: string) =>
          Effect.sleep("50 millis").pipe(
            Effect.map(() => {
              reads += 1;
              return "rows";
            })
          ),
        timeToLive: Duration.seconds(5),
      });
      const first = yield* Effect.fork(sharedGet(cache, "list"));
      yield* Effect.sleep("5 millis");
      const second = yield* Effect.fork(Effect.exit(sharedGet(cache, "list")));
      yield* Effect.sleep("5 millis");
      yield* Fiber.interrupt(first);
      return { exit: yield* Fiber.join(second), reads };
    })
  );
  expect(outcome.exit).toEqual(Exit.succeed("rows"));
  expect(outcome.reads).toBe(1);
});
