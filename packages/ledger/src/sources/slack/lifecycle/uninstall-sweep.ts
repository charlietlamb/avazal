import { Context, Duration, Effect, Layer, Schedule } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { SlackInstalls } from "../store/slack-installs";
import { SlackPurgeStore } from "../store/slack-purge-store";

const SHRED_AFTER = Duration.days(30);
const SWEEP_EVERY = Duration.hours(1);

export class UninstallSweep extends Context.Tag(
  "@avazal/ledger/UninstallSweep"
)<
  UninstallSweep,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never, never, never>;
  }
>() {}

export const UninstallSweepLive = Layer.effect(
  UninstallSweep,
  Effect.gen(function* () {
    const installs = yield* SlackInstalls;
    const purge = yield* SlackPurgeStore;

    const runOnce = Effect.gen(function* () {
      const due = yield* installs.dueShreds(SHRED_AFTER);
      const erased = yield* Effect.forEach(
        due,
        ({ orgId, sourceId, disabledAt }) =>
          purge
            .eraseUninstalled(orgId, sourceId, disabledAt)
            .pipe(Effect.annotateLogs({ sourceId }))
      );
      return erased.filter(Boolean).length;
    }).pipe(Effect.withSpan("UninstallSweep.runOnce"));

    const run = runOnce.pipe(
      Effect.catchAll((error) =>
        Effect.logWarning("uninstall sweep failed", error)
      ),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY))
    ) as Effect.Effect<never>;

    return UninstallSweep.of({ runOnce, run });
  })
);
