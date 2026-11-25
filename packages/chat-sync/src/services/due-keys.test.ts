import { expect, test } from "bun:test";
import { Effect, TestClock, TestContext } from "effect";
import { makeDueKeys } from "./due-keys";

test("a key is due once per window and others are independent", async () => {
  const seen = await Effect.gen(function* () {
    const due = yield* makeDueKeys("1 minute");
    const first = [yield* due("a"), yield* due("a"), yield* due("b")];
    yield* TestClock.adjust("61 seconds");
    return [...first, yield* due("a")];
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

  expect(seen).toEqual([true, false, true, true]);
});
