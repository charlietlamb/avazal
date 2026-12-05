import { Config, Effect, Record } from "effect";

const PROBE_TIMEOUT = "5 seconds";
const RESULT_TTL = "1 minute";

const passes = <R>(name: string, probe: Effect.Effect<boolean, unknown, R>) =>
  probe.pipe(
    Effect.timeoutFail({
      duration: PROBE_TIMEOUT,
      onTimeout: () => "timed out",
    }),
    Effect.tap((ok) =>
      ok ? Effect.void : Effect.logWarning(`deep health ${name} mismatch`)
    ),
    Effect.catchAllCause((cause) =>
      Effect.logWarning(`deep health ${name} failed`, cause).pipe(
        Effect.as(false)
      )
    )
  );

export const makeDeepHealthReport = <K extends string, R>(
  probes: Record<K, Effect.Effect<boolean, unknown, R>>
) =>
  Effect.gen(function* () {
    const revision = yield* Config.string("BUILD_REVISION").pipe(
      Effect.orElseSucceed(() => "development")
    );
    return yield* Effect.cachedWithTTL(
      Effect.forEach(
        Record.toEntries(probes),
        ([name, probe]) =>
          Effect.map(passes(name, probe), (ok) => [name, ok] as const),
        { concurrency: "unbounded" }
      ).pipe(
        Effect.map((entries) => ({
          ok: entries.every(([, ok]) => ok),
          revision,
          ...(Record.fromEntries(entries) as Record<K, boolean>),
        }))
      ),
      RESULT_TTL
    );
  });
