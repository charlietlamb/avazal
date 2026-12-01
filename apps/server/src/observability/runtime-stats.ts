import { Clock, Duration, Effect, Layer } from "effect";
import { Admission } from "../http/admission";
import { MemoryGate, toMb } from "../http/memory-gate";
import { busiestRoutes, RouteTally } from "./route-tally";

const BUSIEST_ROUTES = 8;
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

const report = Effect.gen(function* () {
  const cpuBefore = yield* Effect.sync(() => process.cpuUsage());
  const start = yield* Clock.currentTimeMillis;
  const lagsMs = yield* Effect.replicateEffect(lag, SAMPLES_PER_REPORT);
  const cpu = yield* Effect.sync(() => process.cpuUsage(cpuBefore));
  const wallMs = (yield* Clock.currentTimeMillis) - start;
  const memory = yield* Effect.sync(() => process.memoryUsage());
  const routes = yield* (yield* RouteTally).drain;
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
      requests: [...routes.values()].reduce((sum, count) => sum + count, 0),
      busiestRoutes: busiestRoutes(routes, BUSIEST_ROUTES),
      shedRequests,
      busyRequests,
    })
  );
});

export const RuntimeStatsLive = Layer.scopedDiscard(
  Effect.forkScoped(Effect.forever(report))
);
