import { expect, test } from "bun:test";
import {
  Duration,
  Effect,
  Either,
  Option,
  Ref,
  type Scope,
  TestClock,
  TestContext,
} from "effect";
import {
  accessConfirmations,
  type ConfirmationStore,
} from "../src/adapters/access-confirmations";

type Failure = "busy" | "denied";
type Outcome = Failure | "ok";

const memoryStore = (
  saved: Ref.Ref<Option.Option<Date>>
): ConfirmationStore<string> => ({
  confirmedAt: () => Ref.get(saved),
  confirm: (_, at) => Ref.set(saved, Option.some(at)),
  forget: () => Ref.set(saved, Option.none()),
});

const checks = (outcomes: Outcome[], saved?: Ref.Ref<Option.Option<Date>>) =>
  Effect.gen(function* () {
    let calls = 0;
    const confirmed = accessConfirmations<string, Failure>(
      memoryStore(saved ?? (yield* Ref.make(Option.none<Date>()))),
      (error) => error === "busy",
      Duration.minutes(5),
      yield* Effect.scope
    );
    const check = Effect.suspend(() => {
      calls += 1;
      const outcome = outcomes.shift() ?? "ok";
      return outcome === "ok" ? Effect.void : Effect.fail(outcome);
    });
    return {
      run: confirmed("user:workspace:F1", check).pipe(Effect.either),
      list: confirmed("user:workspace:F1", check, true).pipe(Effect.either),
      calls: () => calls,
    };
  });

const after = (minutes: number) => TestClock.adjust(`${minutes} minutes`);

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
  Effect.runPromise(
    effect.pipe(Effect.scoped, Effect.provide(TestContext.TestContext))
  );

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
      yield* after(7 * 24 * 60 + 1);
      return yield* access.run;
    })
  );
  expect(result).toEqual(Either.left("busy"));
});

test("a confirmation survives a restart and covers a busy Slack", async () => {
  const result = await run(
    Effect.gen(function* () {
      const saved = yield* Ref.make(Option.none<Date>());
      yield* (yield* checks(["ok"], saved)).run;
      yield* after(10);
      return yield* (yield* checks(["busy"], saved)).run;
    })
  );
  expect(Either.isRight(result)).toBe(true);
});

test("a busy Slack hours after the last check keeps the canvas", async () => {
  const result = await run(
    Effect.gen(function* () {
      const access = yield* checks(["ok", "busy"]);
      yield* access.run;
      yield* after(12 * 60);
      return yield* access.run;
    })
  );
  expect(Either.isRight(result)).toBe(true);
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

test("a listing shows a stale confirmation at once and rechecks behind it", async () => {
  const result = await run(
    Effect.gen(function* () {
      const access = yield* checks(["ok", "denied", "denied"]);
      yield* access.run;
      yield* after(10);
      const listed = yield* access.list;
      yield* TestClock.adjust("1 millis");
      const relisted = yield* access.list;
      return { listed, relisted, calls: access.calls() };
    })
  );
  expect(Either.isRight(result.listed)).toBe(true);
  expect(result.relisted).toEqual(Either.left("denied"));
  expect(result.calls).toBe(3);
});

test("a listing waits for Slack when nothing is confirmed", async () => {
  const result = await run(
    Effect.gen(function* () {
      const access = yield* checks(["denied"]);
      return yield* access.list;
    })
  );
  expect(result).toEqual(Either.left("denied"));
});
