import { DocumentSync } from "@avazal/documents/sync/document-sync";
import { Config, Effect, Layer, Schedule } from "effect";
import { INTERVALS } from "./intervals";
import { keepRunning } from "./keep-running";

export const DocumentWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const enabled = yield* Config.boolean("DOCUMENT_WORKER_ENABLED").pipe(
      Config.withDefault(true)
    );
    if (!enabled) {
      return;
    }
    const documents = yield* DocumentSync;
    const recover = documents
      .recover()
      .pipe(
        keepRunning("document operation recovery failed"),
        Effect.repeat(Schedule.spaced(INTERVALS.documentRecovery))
      );
    const refresh = documents
      .refreshAll()
      .pipe(
        keepRunning("document refresh failed"),
        Effect.repeat(Schedule.spaced(INTERVALS.documentRefresh))
      );
    const sweep = documents
      .sweepRevisions()
      .pipe(
        keepRunning("document revision sweep failed"),
        Effect.repeat(Schedule.spaced(INTERVALS.documentRevisionSweep))
      );
    yield* Effect.forkScoped(recover);
    yield* Effect.forkScoped(refresh);
    yield* Effect.forkScoped(sweep);
  })
);
