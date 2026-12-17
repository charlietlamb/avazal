import { profile } from "bun:jsc";
import { dirname } from "node:path";
import { setTimeout } from "node:timers/promises";
import { Clock, Config, Effect } from "effect";
import { summarizeStallProfile } from "./stall-profile-summary";

const TRIGGER_LAG_MS = 2000;
const CAPTURE_MS = 30_000;
const SAMPLE_INTERVAL_US = 50_000;
const REVISION = /^[a-f0-9]{40}$/;
const COOLDOWN_MS = 60_000;
const MAX_CAPTURES = 3;

const capture = (triggerLagMs: number, revision: string) =>
  Effect.tryPromise({
    try: async (signal) => {
      const result = await profile(
        () => setTimeout(CAPTURE_MS, undefined, { signal }),
        SAMPLE_INTERVAL_US
      );
      return summarizeStallProfile(
        result.stackTraces.traces,
        dirname(dirname(Bun.main))
      );
    },
    catch: () => undefined,
  }).pipe(
    Effect.matchEffect({
      onFailure: () =>
        Effect.logWarning("event loop stall profile unavailable"),
      onSuccess: ({ hotSites, ...summary }) =>
        Effect.logWarning("event loop stall profile").pipe(
          Effect.annotateLogs({
            ...summary,
            revision,
            triggerLagMs,
            hotSites: JSON.stringify(hotSites),
          })
        ),
    })
  );

export const budgetStallCaptures = (
  capture: (triggerLagMs: number) => Effect.Effect<void>
) => {
  let captures = 0;
  let running = false;
  let nextCaptureMs = 0;

  return (lagMs: number) =>
    Effect.gen(function* () {
      if (lagMs < TRIGGER_LAG_MS || running || captures >= MAX_CAPTURES) {
        return;
      }
      const now = yield* Clock.currentTimeMillis;
      if (now < nextCaptureMs) {
        return;
      }
      captures += 1;
      running = true;
      nextCaptureMs = now + COOLDOWN_MS;
      yield* capture(lagMs).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            running = false;
          })
        ),
        Effect.forkScoped
      );
    });
};

export const makeStallObserver = Effect.gen(function* () {
  const enabled = yield* Config.boolean("EVENT_LOOP_STALL_PROFILE").pipe(
    Config.withDefault(false),
    Effect.orElseSucceed(() => false)
  );
  if (!enabled) {
    return;
  }
  const buildRevision = yield* Config.string("BUILD_REVISION").pipe(
    Config.withDefault("")
  );
  const revision = REVISION.test(buildRevision) ? buildRevision : "unknown";
  return budgetStallCaptures((lagMs) => capture(lagMs, revision));
});
