import { expect, test } from "bun:test";
import { Deferred, Effect, Fiber } from "effect";
import { makeJevMeter } from "./meter";
import {
  JEV_MAX_INPUT_TOKENS,
  SCENARIO_JEV_MODEL,
  scenarioJevCostUsd,
} from "./pricing";

const decision = {
  model: SCENARIO_JEV_MODEL,
  usage: { inputTokens: 100, outputTokens: 7 },
  answers: { matches: 0.9 },
};

const limits = { maxCalls: 2, maxUsd: 1 };
const attemptCost = scenarioJevCostUsd(JEV_MAX_INPUT_TOKENS);

test("measures provider tokens and cost per stage without changing the decision", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter(limits);
      const result = yield* meter.measure("pair", Effect.succeed(decision));
      expect(result).toBe(decision);
      expect(yield* meter.snapshot).toEqual({
        attempts: [
          {
            stage: "pair",
            status: "measured",
            model: SCENARIO_JEV_MODEL,
            usage: decision.usage,
            costUsd: 0.000_004_2,
            ms: expect.any(Number),
          },
        ],
        calls: 1,
        unmeteredCalls: 0,
        replayHits: 0,
        inputTokens: 100,
        outputTokens: 7,
        costUsd: 0.000_004_2,
        reservedUsd: 0.000_004_2,
      });
    })
  ));

test("reserves the documented worst case before dispatching", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter({ ...limits, maxUsd: attemptCost });
      yield* meter.measure("pair", Effect.succeed(decision));
      const error = yield* Effect.flip(
        meter.measure("pair", Effect.die("ran"))
      );
      expect(error.reason).toBe("cost-limit");
      expect((yield* meter.snapshot).calls).toBe(1);

      const disabled = yield* makeJevMeter({ ...limits, maxUsd: 0 });
      const disabledError = yield* Effect.flip(
        disabled.measure("pair", Effect.die("ran"))
      );
      expect(disabledError.reason).toBe("cost-limit");
      expect((yield* disabled.snapshot).calls).toBe(0);
    })
  ));

test("serializes dispatches across stages under a single call limit", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter({ ...limits, maxCalls: 1 });
      const started = yield* Deferred.make<void>();
      const finish = yield* Deferred.make<void>();
      const first = yield* Effect.fork(
        meter.measure(
          "pair",
          Deferred.succeed(started, undefined).pipe(
            Effect.andThen(Deferred.await(finish)),
            Effect.as(decision)
          )
        )
      );
      yield* Deferred.await(started);
      const second = yield* Effect.fork(
        Effect.flip(meter.measure("inference", Effect.die("ran")))
      );
      yield* Deferred.succeed(finish, undefined);
      yield* Fiber.join(first);
      expect((yield* Fiber.join(second)).reason).toBe("call-limit");
      expect((yield* meter.snapshot).calls).toBe(1);
    })
  ));

test.each([
  ["request failure", Effect.fail("timeout")],
  ["missing usage", Effect.succeed({ model: SCENARIO_JEV_MODEL })],
  [
    "invalid usage",
    Effect.succeed({
      ...decision,
      usage: { ...decision.usage, outputTokens: -1 },
    }),
  ],
  [
    "usage above the reservation",
    Effect.succeed({
      ...decision,
      usage: { ...decision.usage, inputTokens: JEV_MAX_INPUT_TOKENS + 1 },
    }),
  ],
  ["unexpected model", Effect.succeed({ ...decision, model: "jev-latest" })],
] as const)("stops after %s and counts the attempt", (_, dispatch) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter(limits);
      yield* Effect.flip(meter.measure("pair", dispatch));
      const error = yield* Effect.flip(
        meter.measure("inference", Effect.die("ran"))
      );
      expect(error.reason).toBe("unmetered-attempt");
      expect(yield* meter.snapshot).toMatchObject({
        attempts: [{ stage: "pair", status: "unmetered" }],
        calls: 1,
        unmeteredCalls: 1,
        reservedUsd: attemptCost,
      });
    })
  ));

test("keeps an interrupted dispatch reserved and refuses further calls", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter(limits);
      const started = yield* Deferred.make<void>();
      const fiber = yield* Effect.fork(
        meter.measure(
          "pair",
          Deferred.succeed(started, undefined).pipe(
            Effect.andThen(Effect.never)
          )
        )
      );
      yield* Deferred.await(started);
      yield* Fiber.interrupt(fiber);
      const error = yield* Effect.flip(
        meter.measure("pair", Effect.die("ran"))
      );
      expect(error.reason).toBe("unmetered-attempt");
      expect((yield* meter.snapshot).reservedUsd).toBe(attemptCost);
    })
  ));

test("clears replay between fixtures while retaining the campaign budget", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter(limits);
      const request = { key: "same prompt", questions: 1 };
      const dispatch = meter.measureReplay(
        "link",
        request,
        Effect.succeed(decision)
      );
      expect((yield* dispatch).replayed).toBe(false);
      expect((yield* dispatch).replayed).toBe(true);
      yield* meter.clearReplay;
      expect((yield* dispatch).replayed).toBe(false);
      expect((yield* meter.snapshot).calls).toBe(2);
      expect((yield* meter.snapshot).replayHits).toBe(1);
    })
  ));
