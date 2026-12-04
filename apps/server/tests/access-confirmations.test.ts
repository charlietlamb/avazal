import { expect, test } from "bun:test";
import {
  Clock,
  Deferred,
  Duration,
  Effect,
  Either,
  Fiber,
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

const withAccessPath = <A>(check: Effect.Effect<A>) =>
  Effect.useSpan("DocumentSourceAccess.check", (span) =>
    check.pipe(
      Effect.withParentSpan(span),
      Effect.map((result) => ({
        result,
        path: span.attributes.get("access.path"),
      }))
    )
  );

test("a confirmed check is reused while fresh", async () => {
  const calls = await run(
    Effect.gen(function* () {
      const access = yield* checks([]);
      expect((yield* withAccessPath(access.run)).path).toBe("awaited_recheck");
      yield* after(4);
      yield* access.run;
      expect((yield* withAccessPath(access.list)).path).toBe(
        "fresh_confirmation"
      );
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

const delayedCheck = (at = Option.some(new Date(0))) =>
  Effect.gen(function* () {
    const saved = yield* Ref.make(at);
    const started = yield* Deferred.make<void>();
    const outcome = yield* Deferred.make<void, Failure>();
    const interrupted = yield* Deferred.make<void>();
    const confirmed = accessConfirmations<string, Failure>(
      memoryStore(saved),
      (error) => error === "busy",
      Duration.minutes(5),
      yield* Effect.scope
    );
    let calls = 0;
    const check = Effect.gen(function* () {
      calls += 1;
      yield* Deferred.succeed(started, undefined);
      yield* outcome;
    }).pipe(Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined)));
    return {
      list: confirmed("user:workspace:F1", check, true).pipe(Effect.either),
      run: confirmed("user:workspace:F1", check).pipe(Effect.either),
      saved: Ref.get(saved),
      calls: () => calls,
      started,
      outcome,
      interrupted,
    };
  });

test("listings return before delayed revalidation and share it with direct reads", async () => {
  await run(
    Effect.gen(function* () {
      const access = yield* delayedCheck();
      yield* after(10);
      const before = yield* Clock.currentTimeMillis;
      expect(yield* withAccessPath(access.list)).toEqual({
        result: Either.right(undefined),
        path: "stale_recheck",
      });
      yield* access.started;
      yield* Effect.all(
        Array.from({ length: 8 }, () => access.list),
        {
          concurrency: "unbounded",
        }
      );
      expect(access.calls()).toBe(1);
      expect(yield* Clock.currentTimeMillis).toBe(before);
      const reading = yield* Effect.fork(access.run);
      yield* TestClock.adjust("1 millis");
      expect(Option.isNone(yield* Fiber.poll(reading))).toBe(true);
      yield* Deferred.fail(access.outcome, "denied");
      expect(yield* Fiber.join(reading)).toEqual(Either.left("denied"));
      expect(Option.isNone(yield* access.saved)).toBe(true);
      expect(yield* access.list).toEqual(Either.left("denied"));
      expect(access.calls()).toBe(2);
    })
  );
});

test("successful delayed revalidation refreshes the confirmation", async () => {
  await run(
    Effect.gen(function* () {
      const access = yield* delayedCheck();
      yield* after(10);
      yield* access.list;
      yield* access.started;
      yield* after(1);
      yield* Deferred.succeed(access.outcome, undefined);
      expect(Either.isRight(yield* access.run)).toBe(true);
      expect(yield* access.saved).toEqual(Option.some(new Date(11 * 60_000)));
      expect(Either.isRight(yield* access.list)).toBe(true);
      expect(access.calls()).toBe(1);
    })
  );
});

test("busy delayed revalidation does not renew or forget a confirmation", async () => {
  await run(
    Effect.gen(function* () {
      const access = yield* delayedCheck();
      yield* after(10);
      yield* access.list;
      yield* access.started;
      yield* Deferred.fail(access.outcome, "busy");
      expect(Either.isRight(yield* access.run)).toBe(true);
      expect(yield* access.saved).toEqual(Option.some(new Date(0)));
      yield* after(7 * 24 * 60 - 10);
      expect(yield* access.list).toEqual(Either.left("busy"));
      expect(yield* access.saved).toEqual(Option.some(new Date(0)));
      expect(access.calls()).toBe(2);
    })
  );
});

test("expiry during revalidation blocks later listings and rejects a busy provider", async () => {
  await run(
    Effect.gen(function* () {
      const access = yield* delayedCheck();
      yield* after(10);
      yield* access.list;
      yield* access.started;
      yield* after(7 * 24 * 60 - 10);
      const listing = yield* Effect.fork(access.list);
      yield* TestClock.adjust("1 millis");
      expect(Option.isNone(yield* Fiber.poll(listing))).toBe(true);
      yield* Deferred.fail(access.outcome, "busy");
      expect(yield* Fiber.join(listing)).toEqual(Either.left("busy"));
      expect(access.calls()).toBe(1);
    })
  );
});

test("background revalidation ends with its service scope", async () => {
  await run(
    Effect.gen(function* () {
      const interrupted = yield* Effect.scoped(
        Effect.gen(function* () {
          const access = yield* delayedCheck();
          yield* after(10);
          yield* access.list;
          yield* access.started;
          return access.interrupted;
        })
      );
      expect(yield* Deferred.isDone(interrupted)).toBe(true);
    })
  );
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

test("an unconfirmed listing waits for delayed provider approval", async () => {
  await run(
    Effect.gen(function* () {
      const access = yield* delayedCheck(Option.none());
      const listing = yield* Effect.fork(access.list);
      yield* access.started;
      expect(Option.isNone(yield* Fiber.poll(listing))).toBe(true);
      yield* Deferred.fail(access.outcome, "denied");
      expect(yield* Fiber.join(listing)).toEqual(Either.left("denied"));
      expect(Option.isNone(yield* access.saved)).toBe(true);
    })
  );
});

test("40 delayed rechecks share an eight-request limit without blocking listings", async () => {
  await run(
    Effect.gen(function* () {
      const keys = Array.from({ length: 40 }, (_, index) => `F${index}`);
      const saved = new Map(keys.map((key) => [key, new Date(0)]));
      const confirmed = accessConfirmations<string, never>(
        {
          confirmedAt: (key) =>
            Effect.sync(() => Option.fromNullable(saved.get(key))),
          confirm: (key, at) =>
            Effect.sync(() => {
              saved.set(key, at);
            }),
          forget: (key) =>
            Effect.sync(() => {
              saved.delete(key);
            }),
        },
        () => false,
        Duration.minutes(5),
        yield* Effect.scope
      );
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let active = 0;
      let peak = 0;
      let calls = 0;
      const check = Effect.gen(function* () {
        active += 1;
        calls += 1;
        peak = Math.max(peak, active);
        if (active === 8) {
          yield* Deferred.succeed(started, undefined);
        }
        yield* release;
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            active -= 1;
          })
        )
      );
      yield* after(10);
      const before = yield* Clock.currentTimeMillis;
      yield* Effect.forEach(keys, (key) => confirmed(key, check, true), {
        concurrency: 8,
      });
      yield* started;
      yield* Effect.forEach(keys, (key) => confirmed(key, check, true), {
        concurrency: 8,
      });
      expect(yield* Clock.currentTimeMillis).toBe(before);
      expect(yield* Deferred.isDone(release)).toBe(false);
      expect(calls).toBe(8);
      expect(active).toBe(8);
      yield* Deferred.succeed(release, undefined);
      yield* Effect.forEach(keys, (key) => confirmed(key, check), {
        concurrency: 8,
      });
      expect(calls).toBe(40);
      expect(peak).toBe(8);
      expect(active).toBe(0);
    })
  );
});
