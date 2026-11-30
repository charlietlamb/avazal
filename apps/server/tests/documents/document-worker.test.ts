import { expect } from "bun:test";
import { DocumentSync } from "@avazal/documents/sync/document-sync";
import {
  DocumentWake,
  DocumentWakeLive,
} from "@avazal/documents/sync/document-wake";
import { it } from "@avazal/testing/effect-test";
import {
  Cause,
  ConfigProvider,
  Effect,
  Layer,
  Logger,
  Option,
  Ref,
  TestClock,
} from "effect";
import { DocumentWorkerLive } from "../../src/worker/document-worker";

process.env.WORKER_WARM_UP_SECONDS = "0";

it.effect("disabled document worker performs no recovery or refresh", () =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    const unexpected = () => Effect.die("Unexpected worker operation");
    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* Layer.build(DocumentWorkerLive);
        yield* TestClock.adjust("1 minute");
        expect(yield* Ref.get(calls)).toBe(0);
      }).pipe(
        Effect.provideService(DocumentSync, {
          connect: unexpected,
          refresh: unexpected,
          publish: unexpected,
          operation: unexpected,
          process: unexpected,
          refreshSource: unexpected,
          recover: () =>
            Ref.update(calls, (n) => n + 1).pipe(Effect.as(Option.none())),
          refreshAll: () =>
            Ref.update(calls, (n) => n + 1).pipe(Effect.as(Option.none())),
          sweepRevisions: () =>
            Ref.update(calls, (n) => n + 1).pipe(Effect.as(0)),
        }),
        Effect.provide(DocumentWakeLive),
        Effect.withConfigProvider(
          ConfigProvider.fromMap(
            new Map([["DOCUMENT_WORKER_ENABLED", "false"]])
          )
        )
      )
    );
  })
);

it.effect(
  "document worker survives provider defects and stops with its scope",
  () =>
    Effect.gen(function* () {
      const recoveries = yield* Ref.make(0);
      const refreshes = yield* Ref.make(0);
      const sweeps = yield* Ref.make(0);
      const wake = yield* Effect.provide(DocumentWake, DocumentWakeLive);
      const unexpected = () => Effect.die("Unexpected worker operation");
      const sync = DocumentSync.of({
        connect: unexpected,
        refresh: unexpected,
        publish: unexpected,
        operation: unexpected,
        process: unexpected,
        refreshSource: unexpected,
        recover: () =>
          Ref.updateAndGet(recoveries, (n) => n + 1).pipe(
            Effect.flatMap((n) =>
              n === 1
                ? Effect.die("Provider defect")
                : Effect.succeed(Option.none())
            )
          ),
        refreshAll: () =>
          Ref.updateAndGet(refreshes, (n) => n + 1).pipe(
            Effect.flatMap((n) =>
              n === 1
                ? Effect.die("Storage defect")
                : Effect.succeed(Option.none())
            )
          ),
        sweepRevisions: () =>
          Ref.updateAndGet(sweeps, (n) => n + 1).pipe(
            Effect.flatMap((n) =>
              n === 1 ? Effect.die("Bucket defect") : Effect.succeed(0)
            )
          ),
      });
      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* Layer.build(
            DocumentWorkerLive.pipe(
              Layer.provide(Layer.succeed(DocumentSync, sync)),
              Layer.provide(Layer.succeed(DocumentWake, wake))
            )
          );
          yield* TestClock.adjust("31 seconds");
          expect(yield* Ref.get(recoveries)).toBe(2);
          expect(yield* Ref.get(refreshes)).toBe(2);
          expect(yield* Ref.get(sweeps)).toBe(0);
          yield* TestClock.adjust("15 minutes");
          expect(yield* Ref.get(sweeps)).toBe(1);
          yield* TestClock.adjust("1 day");
          expect(yield* Ref.get(sweeps)).toBe(2);
          expect(yield* Ref.get(recoveries)).toBe(2);
          yield* wake.operations.nudge;
          yield* TestClock.adjust("2 seconds");
          expect(yield* Ref.get(recoveries)).toBe(3);
          expect(yield* Ref.get(sweeps)).toBe(2);
        })
      );
      yield* TestClock.adjust("2 days");
      expect(yield* Ref.get(recoveries)).toBe(3);
      expect(yield* Ref.get(sweeps)).toBe(2);
    })
);

it.effect("document worker logs the cause of a failed refresh", () =>
  Effect.gen(function* () {
    const logged = yield* Ref.make<string[]>([]);
    const unexpected = () => Effect.die("Unexpected worker operation");
    const capture = Logger.make(({ message, cause }) => {
      Effect.runSync(
        Ref.update(logged, (lines) => [
          ...lines,
          `${String(message)}: ${Cause.pretty(cause)}`,
        ])
      );
    });
    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* Layer.build(
          DocumentWorkerLive.pipe(
            Layer.provide(
              Layer.succeed(
                DocumentSync,
                DocumentSync.of({
                  connect: unexpected,
                  refresh: unexpected,
                  publish: unexpected,
                  operation: unexpected,
                  process: unexpected,
                  refreshSource: unexpected,
                  recover: () => Effect.succeed(Option.none()),
                  refreshAll: () => Effect.die("Storage defect"),
                  sweepRevisions: () => Effect.succeed(0),
                })
              )
            ),
            Layer.provide(DocumentWakeLive)
          )
        );
        yield* TestClock.adjust("1 second");
      })
    ).pipe(Effect.provide(Logger.replace(Logger.defaultLogger, capture)));
    expect(
      (yield* Ref.get(logged)).some(
        (line) =>
          line.startsWith("document refresh failed") &&
          line.includes("Storage defect")
      )
    ).toBe(true);
  })
);
