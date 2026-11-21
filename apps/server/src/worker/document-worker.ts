import { runWhenDue } from "@avazal/db/wake";
import { DocumentSync } from "@avazal/documents/sync/document-sync";
import { DocumentWake } from "@avazal/documents/sync/document-wake";
import { Config, Duration, Effect, Layer, Option, Schedule } from "effect";
import { keepRunning } from "./keep-running";

const MIN_PASS_GAP = Duration.seconds(2);
const FAILED_PASS_RETRY = Duration.seconds(30);
const REVISION_SWEEP_EVERY = Duration.days(1);

const duePass = <E, R>(
  message: string,
  pass: Effect.Effect<Option.Option<Duration.Duration>, E, R>
) =>
  pass.pipe(
    keepRunning(message),
    Effect.map((next) =>
      (next ?? Option.some(FAILED_PASS_RETRY)).pipe(
        Option.map((delay) => Duration.max(delay, MIN_PASS_GAP))
      )
    )
  );

export const DocumentWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const enabled = yield* Config.boolean("DOCUMENT_WORKER_ENABLED").pipe(
      Config.withDefault(true)
    );
    if (!enabled) {
      return;
    }
    const documents = yield* DocumentSync;
    const wake = yield* DocumentWake;
    const sweep = documents
      .sweepRevisions()
      .pipe(
        keepRunning("document revision sweep failed"),
        Effect.repeat(Schedule.spaced(REVISION_SWEEP_EVERY))
      );
    yield* Effect.forkScoped(
      runWhenDue(
        wake.operations,
        duePass("document operation recovery failed", documents.recover())
      )
    );
    yield* Effect.forkScoped(
      runWhenDue(
        wake.refresh,
        duePass("document refresh failed", documents.refreshAll())
      )
    );
    yield* Effect.forkScoped(sweep);
  })
);
