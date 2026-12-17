import type { SamplingProfileStackFrame } from "bun:jsc";
import { expect, test } from "bun:test";
import {
  ConfigProvider,
  Deferred,
  Effect,
  TestClock,
  TestContext,
} from "effect";
import {
  budgetStallCaptures,
  makeStallObserver,
} from "../src/observability/stall-profile";
import { summarizeStallProfile } from "../src/observability/stall-profile-summary";

const frame = (sourceURL: string, line: number): SamplingProfileStackFrame => ({
  sourceID: 2,
  sourceURL,
  line,
  column: 7,
  name: "sensitive function name",
  location: "sensitive location",
  category: "FTL",
  flags: 0,
});

test("keeps only aggregate counts and fingerprinted repository sites", () => {
  const local = frame("/app/packages/ai/src/message.ts", 24);
  const foreign = frame("/outside/private-token.ts", 11);
  const unknown = frame("/app/apps/server/server.ts", 0xff_ff_ff_ff);
  const traces = [[foreign, local], [local], [foreign, unknown]].map(
    (frames, timestamp) => ({ frames, timestamp })
  );

  expect(summarizeStallProfile(traces, "/app")).toEqual({
    samples: 3,
    unmappedSamples: 1,
    hotSites: [
      {
        site: `${Bun.CryptoHasher.hash("sha256", "packages/ai/src/message.ts", "hex").slice(0, 12)}:24`,
        samples: 2,
      },
    ],
  });
});

test("limits the number of sites in a diagnostic log", () => {
  const traces = Array.from({ length: 20 }, (_, line) => ({
    frames: [frame("/app/apps/server/server.ts", line + 1)],
    timestamp: line,
  }));
  expect(summarizeStallProfile(traces, "/app").hotSites).toHaveLength(5);
});

test("installs no observer with the default configuration", async () => {
  const config = ConfigProvider.fromMap(new Map());
  const observer = await Effect.runPromise(
    makeStallObserver.pipe(Effect.withConfigProvider(config))
  );
  expect(observer).toBeUndefined();
});

test("waits for a major stall, disallows overlap, cools down, and stops after three captures", async () => {
  const program = Effect.gen(function* () {
    const observed: number[] = [];
    const started = yield* Deferred.make<void>();
    const release = yield* Deferred.make<void>();
    const trigger = budgetStallCaptures((lagMs) =>
      Effect.gen(function* () {
        observed.push(lagMs);
        yield* Deferred.succeed(started, undefined);
        yield* Deferred.await(release);
      })
    );

    yield* trigger(1999);
    expect(observed).toEqual([]);
    yield* trigger(2000);
    yield* Deferred.await(started);
    yield* TestClock.adjust("1 minute");
    yield* trigger(2100);
    expect(observed).toEqual([2000]);
    yield* Deferred.succeed(release, undefined);
    yield* TestClock.adjust(1);
    yield* trigger(2200);
    yield* TestClock.adjust(1);
    yield* trigger(2300);
    yield* TestClock.adjust("1 minute");
    yield* trigger(2400);
    yield* TestClock.adjust("1 minute");
    yield* trigger(2500);
    expect(observed).toEqual([2000, 2200, 2400]);
  });
  await Effect.runPromise(
    program.pipe(Effect.scoped, Effect.provide(TestContext.TestContext))
  );
});
