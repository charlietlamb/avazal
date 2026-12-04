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
      yield* Effect.forEach(
        due,
        ({ orgId, sourceId }) =>
          purge
            .eraseSource(orgId, sourceId)
            .pipe(
              Effect.zipRight(installs.markShredded(orgId, sourceId)),
              Effect.annotateLogs({ sourceId })
            ),
        { discard: true }
      );
      return due.length;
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
