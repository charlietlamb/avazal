import { runWhenDue } from "@avazal/db-client/wake";
import { RunConnections } from "@avazal/triggers/runs/run-connections";
import { RunSessions } from "@avazal/triggers/runs/run-sessions";
import { makeRunWatcher as watchRuns } from "@avazal/triggers/runs/run-watcher";
import { WatchedRuns } from "@avazal/triggers/runs/watched-runs";
import { Effect, Layer, Option } from "effect";
import { Connections } from "../repositories/connections";
import { RunStore } from "../repositories/run-store";
import { makeSessionOf } from "./run-sessions";

const RunSessionsLive = Layer.effect(
  RunSessions,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const sessionOf = yield* makeSessionOf;
    return RunSessions.of({
      sessionOf: (run) =>
        Effect.flatMap(
          store.row(run.id),
          Option.match({ onNone: () => Effect.succeedNone, onSome: sessionOf })
        ),
    });
  })
);

const RunWatcherPortsLive = Layer.mergeAll(
  Layer.effect(WatchedRuns, RunStore),
  Layer.effect(RunConnections, Connections),
  RunSessionsLive
);

export const makeRunWatcher = Effect.provide(watchRuns, RunWatcherPortsLive);

export const RunWatcherLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const { tick, wake } = yield* makeRunWatcher;
    yield* Effect.forkScoped(runWhenDue(wake, tick));
  })
);
