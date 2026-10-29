import { DocumentSync } from "@avazal/documents/document-sync";
import { Cause, Effect, Layer, Schedule } from "effect";

const keepRunning =
  (message: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.catchAllCause((cause) =>
        Cause.isInterruptedOnly(cause)
          ? Effect.interrupt
          : Effect.logWarning(message)
      )
    );

export const DocumentWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const documents = yield* DocumentSync;
    const recover = documents
      .recover()
      .pipe(
        keepRunning("document operation recovery failed"),
        Effect.repeat(Schedule.spaced("2 seconds"))
      );
    const refresh = documents
      .refreshAll()
      .pipe(
        keepRunning("document refresh failed"),
        Effect.repeat(Schedule.spaced("30 seconds"))
      );
    yield* Effect.forkScoped(recover);
    yield* Effect.forkScoped(refresh);
  })
);
