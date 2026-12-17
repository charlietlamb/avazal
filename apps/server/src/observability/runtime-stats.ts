import { Clock, Duration, Effect, Layer, type Scope } from "effect";
import { Admission } from "../http/admission";
import { MemoryGate, toMb } from "../http/memory-gate";
import { RouteTally, summarizeRoutes } from "./route-tally";
import { makeStallObserver } from "./stall-profile";

const SAMPLE = Duration.millis(500);
const SAMPLES_PER_REPORT = 120;
const LAG_PERCENTILE = 0.99;
const MICROS_PER_MILLI = 1000;
const PERCENT = 100;

export interface RuntimeSample {
  readonly cpuMicros: number;
  readonly externalBytes: number;
  readonly heapBytes: number;
  readonly lagsMs: readonly number[];
  readonly rssBytes: number;
  readonly wallMs: number;
}

export const runtimeStats = ({
  cpuMicros,
  wallMs,
  lagsMs,
  rssBytes,
  heapBytes,
  externalBytes,
}: RuntimeSample) => {
  const sorted = lagsMs.toSorted((a, b) => a - b);
  const p99Index = Math.min(
    sorted.length - 1,
    Math.floor(sorted.length * LAG_PERCENTILE)
  );
  return {
    cpuPercent: Math.round((cpuMicros / MICROS_PER_MILLI / wallMs) * PERCENT),
    lagP99Ms: Math.round(sorted[p99Index] ?? 0),
    lagMaxMs: Math.round(sorted.at(-1) ?? 0),
    rssMb: toMb(rssBytes),
    heapMb: toMb(heapBytes),
    externalMb: toMb(externalBytes),
  };
};

const lag = Effect.gen(function* () {
  const before = yield* Clock.currentTimeMillis;
  yield* Effect.sleep(SAMPLE);
  const after = yield* Clock.currentTimeMillis;
  return Math.max(0, after - before - Duration.toMillis(SAMPLE));
});

const report = (sampleLag: Effect.Effect<number, never, Scope.Scope>) =>
  Effect.gen(function* () {
    const cpuBefore = yield* Effect.sync(() => process.cpuUsage());
    const start = yield* Clock.currentTimeMillis;
    const lagsMs = yield* Effect.replicateEffect(sampleLag, SAMPLES_PER_REPORT);
    const cpu = yield* Effect.sync(() => process.cpuUsage(cpuBefore));
    const wallMs = (yield* Clock.currentTimeMillis) - start;
    const memory = yield* Effect.sync(() => process.memoryUsage());
    const routes = yield* (yield* RouteTally).drain;
    const { routeStats, ...routeSummary } = summarizeRoutes(routes);
    const shedRequests = yield* (yield* MemoryGate).drainShed;
    const busyRequests = yield* (yield* Admission).drainRejected;
    yield* Effect.logInfo("runtime stats").pipe(
      Effect.annotateLogs({
        ...runtimeStats({
          cpuMicros: cpu.user + cpu.system,
          wallMs,
          lagsMs,
          rssBytes: memory.rss,
          heapBytes: memory.heapUsed,
          externalBytes: memory.external,
        }),
        ...routeSummary,
        routeStatsJson: JSON.stringify(routeStats),
        shedRequests,
        busyRequests,
      })
    );
  });

export const RuntimeStatsLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const observeLag = yield* makeStallObserver;
    const sampleLag = observeLag ? lag.pipe(Effect.tap(observeLag)) : lag;
    yield* Effect.forkScoped(Effect.forever(report(sampleLag)));
  })
);
