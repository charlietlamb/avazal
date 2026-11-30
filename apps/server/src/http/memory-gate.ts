import { ErrorResponseSchema } from "@avazal/schema/api/api";
import { Clock, Config, Duration, Effect, Schedule } from "effect";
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
    let shedding = false;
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
      if (over === shedding) {
        return;
      }
      shedding = over;
      yield* (
        over
          ? Effect.logWarning("memory high, shedding requests")
          : Effect.logInfo("memory recovered, serving requests")
      ).pipe(
        Effect.annotateLogs({ rssMb: toMb(rss), shedMb: toMb(shedBytes) })
      );
    });

    const busy = () =>
      json(
        ErrorResponseSchema,
        { error: "Server busy" },
        {
          status: 503,
          headers: { "retry-after": String(retryAfterSeconds) },
        }
      );

    const guard =
      (fetch: Fetch): Fetch =>
      (request) =>
        shedding && !ALWAYS_SERVED.has(new URL(request.url).pathname)
          ? Promise.resolve(busy())
          : fetch(request);

    return { guard, sample };
  });

const shedMb = Config.integer("MEMORY_SHED_MB").pipe(Config.withDefault(850));

export const startMemoryGate = Effect.gen(function* () {
  const gate = yield* makeMemoryGate({
    shedBytes: (yield* shedMb) * BYTES_PER_MB,
    retryAfterSeconds: RETRY_AFTER_SECONDS,
    rssBytes: () => process.memoryUsage.rss(),
    collect: () => Bun.gc(true),
  });
  yield* Effect.forkScoped(
    Effect.repeat(gate.sample, Schedule.spaced(SAMPLE_EVERY))
  );
  return gate.guard;
});
