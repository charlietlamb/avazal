import { makeTriggerBacklog } from "@avazal/triggers/backlog/trigger-backlog";
import { Context, Duration, Effect, Layer } from "effect";
import { LedgerDatabase } from "../db/ledger-database";
import { IntakeLimits } from "../intake/intake-limits";
import type { StoreUnavailable } from "../schema/errors";
import { sweepTableNames } from "./sweep-job";
import { wake } from "./sweep-queue";
import { makeSweepStore } from "./sweep-store";

const SWEEP_EVERY = Duration.seconds(30);

export class Sweeper extends Context.Tag("@avazal/ledger/Sweeper")<
  Sweeper,
  {
    readonly sweep: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never>;
  }
>() {}

export const SweeperLive = Layer.effect(
  Sweeper,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { maxAttempts } = yield* IntakeLimits;
    const backlogs = sweepTableNames.map((table) =>
      makeTriggerBacklog(
        { enqueue: (jobs) => wake(db, jobs) },
        makeSweepStore(db, table, maxAttempts)
      )
    );

    const sweep = Effect.forEach(backlogs, (backlog) => backlog.requeue).pipe(
      Effect.map((counts) => counts.reduce((total, count) => total + count, 0)),
      Effect.withSpan("Sweeper.sweep")
    );

    const run = Effect.forever(
      sweep.pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("sweep pass failed", error)
        ),
        Effect.zipRight(Effect.sleep(SWEEP_EVERY))
      )
    ).pipe(Effect.withSpan("Sweeper.run"));

    return Sweeper.of({ sweep, run });
  })
);
