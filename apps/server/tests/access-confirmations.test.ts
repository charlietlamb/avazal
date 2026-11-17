import { expect, test } from "bun:test";
import { Duration, Effect, Either, TestClock, TestContext } from "effect";
import { accessConfirmations } from "../src/adapters/access-confirmations";

type Failure = "busy" | "denied";
type Outcome = Failure | "ok";

const checks = (outcomes: Outcome[]) =>
  Effect.gen(function* () {
    let calls = 0;
    const confirmed = yield* accessConfirmations<Failure>(
      (error) => error === "busy",
      Duration.minutes(5)
    );
    const check = Effect.suspend(() => {
      calls += 1;
      const outcome = outcomes.shift() ?? "ok";
      return outcome === "ok" ? Effect.void : Effect.fail(outcome);
    });
    return {
      run: confirmed("user:workspace:F1", check).pipe(Effect.either),
      calls: () => calls,
    };
  });

const after = (minutes: number) => TestClock.adjust(`${minutes} minutes`);

const run = <A>(effect: Effect.Effect<A>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

test("a confirmed check is reused while fresh", async () => {
  const calls = await run(
    Effect.gen(function* () {
      const access = yield* checks([]);
      yield* access.run;
      yield* after(4);
      yield* access.run;
      return access.calls();
    })
  );
  expect(calls).toBe(1);
});

test("a busy Slack falls back to the last confirmation", async () => {
  const result = await run(
    Effect.gen(function* () {
      const access = yield* checks(["ok", "busy"]);
      yield* access.run;
      yield* after(10);
      return yield* access.run;
    })
  );
  expect(Either.isRight(result)).toBe(true);
});

test("a busy Slack with nothing confirmed fails", async () => {
  const result = await run(
    checks(["busy"]).pipe(Effect.flatMap((access) => access.run))
  );
  expect(result).toEqual(Either.left("busy"));
});

test("a busy Slack past the stale window fails", async () => {
  const result = await run(
    Effect.gen(function* () {
      const access = yield* checks(["ok", "busy"]);
      yield* access.run;
      yield* after(61);
      return yield* access.run;
    })
  );
  expect(result).toEqual(Either.left("busy"));
});

test("a denial forgets the confirmation", async () => {
  const result = await run(
    Effect.gen(function* () {
      const access = yield* checks(["ok", "denied", "busy"]);
      yield* access.run;
      yield* after(6);
      const denied = yield* access.run;
      const busy = yield* access.run;
      return { denied, busy };
    })
  );
  expect(result.denied).toEqual(Either.left("denied"));
  expect(result.busy).toEqual(Either.left("busy"));
});
