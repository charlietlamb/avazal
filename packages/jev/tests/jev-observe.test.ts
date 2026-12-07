import { describe, expect, spyOn, test } from "bun:test";
import { ConfigProvider, Effect, Either, Logger, Ref } from "effect";
import { Jev, jevCostUsd } from "../src/jev";
import { JevHealth, JevHealthLive } from "../src/jev-health";
import { makeJevMemory } from "../src/jev-memory";
import {
  type JevMeterShape,
  meteredAsk,
  SafeguardReached,
} from "../src/jev-meter";
import { Question } from "../src/question";

const relevant = Question.noul({
  instructions: "Is `doc` about billing?",
  criteria: { true: "It is.", false: "It is not." },
});

const observe = (refuse: boolean, overloads = 0) => {
  const logs: Record<string, unknown>[] = [];
  const lines: Record<string, unknown>[] = [];
  const settled: number[] = [];
  const memory = makeJevMemory(() => ({ relevant: 0.8 }));
  memory.overloadNext(overloads);
  const meter: JevMeterShape = {
    reserve: (charge) =>
      refuse
        ? Effect.fail(new SafeguardReached({ meter: charge.meter }))
        : Effect.succeed({ ...charge, at: 0 }),
    settle: (_, spentUsd) => Effect.sync(() => settled.push(spentUsd)),
  };
  const stdout = spyOn(console, "log").mockImplementation((line) => {
    lines.push(JSON.parse(String(line)));
  });
  const logger = Logger.make(({ message, annotations }) => {
    logs.push({ message, ...Object.fromEntries(annotations) });
  });
  const run = Effect.gen(function* () {
    const jev = yield* Jev;
    const result = yield* Effect.either(
      meteredAsk(jev, meter)(
        { account: "org-1", meter: "links" },
        { relevant },
        { doc: "refund please" }
      )
    );
    return { result, status: yield* Ref.get(yield* JevHealth) };
  }).pipe(
    Effect.provide(memory.layer),
    Effect.provide(JevHealthLive),
    Effect.provide(Logger.replace(Logger.defaultLogger, logger)),
    Effect.withConfigProvider(
      ConfigProvider.fromMap(new Map([["NODE_ENV", "production"]]))
    )
  );
  const restored = Effect.ensuring(
    run,
    Effect.sync(() => stdout.mockRestore())
  );
  return Effect.runPromise(restored).then((out) => ({
    ...out,
    calls: logs.filter(({ message }) => String(message) === "jev call"),
    lines,
    settled,
  }));
};

describe("Jev call observability", () => {
  test("logs, meters and emits each call at the cost the usage meter settles", async () => {
    const { result, status, calls, lines, settled } = await observe(false);

    const usage = Either.getOrThrow(result).usage;
    const cost = jevCostUsd(usage);
    expect(calls).toEqual([
      expect.objectContaining({
        outcome: "ok",
        meter: "links",
        orgId: "org-1",
        model: "jev-memory",
        input_tokens: usage.input_tokens,
        output_tokens: usage.output_tokens,
        costUsd: cost,
        questions: "relevant",
      }),
    ]);
    expect(settled).toEqual([cost]);
    expect(lines).toEqual([
      expect.objectContaining({
        Meter: "links",
        Outcome: "ok",
        Calls: 1,
        Errors: 0,
        InputTokens: usage.input_tokens,
        SpendUsd: cost,
      }),
    ]);
    expect(lines[0]?._aws).toMatchObject({
      CloudWatchMetrics: [
        {
          Namespace: "Avazal/Jev",
          Dimensions: [[], ["Meter"], ["Meter", "Outcome"]],
        },
      ],
    });
    expect(status).toMatchObject({
      configured: true,
      keyPrefix: null,
      model: "jev-memory",
      lastOk: { meter: "links", outcome: "ok" },
      lastError: null,
    });
  });

  test("records a failed call and a safeguard refusal as errors", async () => {
    const overloaded = await observe(false, 5);
    const refused = await observe(true);

    expect(overloaded.calls).toEqual([
      expect.objectContaining({ outcome: "overloaded_429", meter: "links" }),
    ]);
    expect(overloaded.settled).toEqual([0]);
    expect(overloaded.status.lastError).toMatchObject({
      meter: "links",
      outcome: "overloaded_429",
    });
    expect(refused.calls).toEqual([
      expect.objectContaining({ outcome: "safeguard", orgId: "org-1" }),
    ]);
    expect(refused.lines).toEqual([
      expect.objectContaining({ Outcome: "safeguard", Errors: 1, Calls: 1 }),
    ]);
  });
});
