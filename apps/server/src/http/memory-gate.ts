import { ErrorResponseSchema } from "@avazal/schema/api/api";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Schedule,
} from "effect";
import { json } from "./json";

const BYTES_PER_MB = 1024 * 1024;
const SAMPLE_EVERY = Duration.seconds(1);
const COLLECT_EVERY = Duration.seconds(10);
const RETRY_AFTER_SECONDS = 5;
const ALWAYS_SERVED = new Set(["/healthz", "/healthz/deep", "/v1/health"]);

type Fetch = (request: Request) => Promise<Response>;

export interface MemoryGateOptions {
  readonly collect: () => void;
  readonly retryAfterSeconds: number;
  readonly rssBytes: () => number;
  readonly shedBytes: number;
}

const toMb = (bytes: number) => Math.round(bytes / BYTES_PER_MB);

export const makeMemoryGate = ({
  collect,
  retryAfterSeconds,
  rssBytes,
  shedBytes,
}: MemoryGateOptions) =>
  Effect.sync(() => {
    let shedSince: number | null = null;
    let shedInEpisode = 0;
    let shedSinceDrain = 0;
    let collectedAt = Number.NEGATIVE_INFINITY;

    const collectIfDue = (now: number) => {
      if (now - collectedAt < Duration.toMillis(COLLECT_EVERY)) {
        return;
      }
      collectedAt = now;
      collect();
    };

    const sample = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      if (rssBytes() >= shedBytes) {
        collectIfDue(now);
      }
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
      return json(
        ErrorResponseSchema,
        { error: "Server busy" },
        {
          status: 503,
          headers: { "retry-after": String(retryAfterSeconds) },
        }
      );
    };

    const guard =
      (fetch: Fetch): Fetch =>
      (request) =>
        shedSince !== null && !ALWAYS_SERVED.has(new URL(request.url).pathname)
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
      retryAfterSeconds: RETRY_AFTER_SECONDS,
      rssBytes: () => process.memoryUsage.rss(),
      collect: () => Bun.gc(true),
    });
    yield* Effect.forkScoped(
      Effect.repeat(sample, Schedule.spaced(SAMPLE_EVERY))
    );
    return MemoryGate.of({ guard, drainShed });
  })
);
