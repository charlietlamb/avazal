import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Schedule,
} from "effect";
import { type Fetch, isAlwaysServed, serverBusy } from "./server-busy";

const BYTES_PER_MB = 1024 * 1024;
const SAMPLE_EVERY = Duration.seconds(1);
const COLLECT_FIRST = Duration.toMillis("10 seconds");
const COLLECT_AT_MOST = Duration.toMillis("5 minutes");

export interface MemoryGateOptions {
  readonly collect: () => void;
  readonly rssBytes: () => number;
  readonly shedBytes: number;
}

export const toMb = (bytes: number) => Math.round(bytes / BYTES_PER_MB);

export const makeMemoryGate = ({
  collect,
  rssBytes,
  shedBytes,
}: MemoryGateOptions) =>
  Effect.sync(() => {
    let shedSince: number | null = null;
    let shedInEpisode = 0;
    let shedSinceDrain = 0;
    let collectedAt = Number.NEGATIVE_INFINITY;
    let collectEvery = COLLECT_FIRST;

    const collectIfDue = (now: number) => {
      if (rssBytes() < shedBytes) {
        collectEvery = COLLECT_FIRST;
        return;
      }
      if (now - collectedAt < collectEvery) {
        return;
      }
      collectedAt = now;
      collect();
      if (rssBytes() >= shedBytes) {
        collectEvery = Math.min(collectEvery * 2, COLLECT_AT_MOST);
      }
    };

    const sample = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      collectIfDue(now);
      const rss = rssBytes();
      const over = rss >= shedBytes;
      if (over === (shedSince !== null)) {
        return;
      }
      const annotations = { rssMb: toMb(rss), shedMb: toMb(shedBytes) };
      if (over) {
        shedSince = now;
        shedInEpisode = 0;
        yield* Effect.logWarning("memory high, shedding requests").pipe(
          Effect.annotateLogs(annotations)
        );
        return;
      }
      yield* Effect.logWarning("memory recovered, serving requests").pipe(
        Effect.annotateLogs({
          ...annotations,
          shedRequests: shedInEpisode,
          shedSeconds: Math.round((now - (shedSince ?? now)) / 1000),
        })
      );
      shedSince = null;
    });

    const busy = () => {
      shedInEpisode += 1;
      shedSinceDrain += 1;
      return serverBusy();
    };

    const guard =
      (fetch: Fetch): Fetch =>
      (request) =>
        shedSince !== null && !isAlwaysServed(request)
          ? Promise.resolve(busy())
          : fetch(request);

    const drainShed = Effect.sync(() => {
      const shed = shedSinceDrain;
      shedSinceDrain = 0;
      return shed;
    });

    return { guard, sample, drainShed };
  });

interface MemoryGateShape {
  readonly drainShed: Effect.Effect<number>;
  readonly guard: (fetch: Fetch) => Fetch;
}

export class MemoryGate extends Context.Tag("@avazal/server/MemoryGate")<
  MemoryGate,
  MemoryGateShape
>() {}

const shedMb = Config.integer("MEMORY_SHED_MB").pipe(Config.withDefault(850));

export const MemoryGateLive = Layer.scoped(
  MemoryGate,
  Effect.gen(function* () {
    const { guard, sample, drainShed } = yield* makeMemoryGate({
      shedBytes: (yield* shedMb) * BYTES_PER_MB,
      rssBytes: () => process.memoryUsage.rss(),
      collect: () => Bun.gc(true),
    });
    yield* Effect.forkScoped(
      Effect.repeat(sample, Schedule.spaced(SAMPLE_EVERY))
    );
    return MemoryGate.of({ guard, drainShed });
  })
);
