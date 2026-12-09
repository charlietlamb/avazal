import type { Subprocess } from "bun";
import { Clock, Duration, Effect, Option, Ref, Schedule } from "effect";

export interface Watched {
  readonly kind: "turn" | "call";
  readonly runId: string;
  readonly since: number;
}

export interface Deadlines {
  readonly call: Duration.Duration;
  readonly stall: Duration.Duration;
  readonly startup: Duration.Duration;
  readonly turn: Duration.Duration;
}

export const AGENT_DEADLINES: Deadlines = {
  call: Duration.seconds(90),
  startup: Duration.minutes(1),
  stall: Duration.seconds(10),
  turn: Duration.minutes(3),
};

const PING = Duration.seconds(1);

export interface EveChild {
  readonly alive: (origin: string) => Promise<readonly Watched[]>;
  readonly cancel: (origin: string, runId: string) => Promise<unknown>;
  readonly spawn: (
    heard: (signal: EveSignal, child: Subprocess) => void
  ) => Subprocess;
}

export type EveSignal =
  | { readonly origin: string }
  | { readonly opened: string };

interface State {
  readonly child: Subprocess;
  readonly lastOk: Option.Option<number>;
  readonly origin: Option.Option<string>;
  readonly owed: ReadonlySet<string>;
  readonly recent: ReadonlyMap<string, number>;
  readonly spawnedAt: number;
}

const runsOf = (watched: readonly Watched[]) =>
  new Set(watched.map(({ runId }) => runId));

export const overdueRuns = (
  watched: readonly Watched[],
  now: number,
  deadlines: Deadlines
) =>
  runsOf(
    watched.filter(
      ({ kind, since }) => now - since > Duration.toMillis(deadlines[kind])
    )
  );

export const seenWithin = (
  recent: ReadonlyMap<string, number>,
  watched: readonly Watched[],
  now: number,
  window: Duration.Duration
): ReadonlyMap<string, number> =>
  new Map([
    ...[...recent].filter(
      ([, seen]) => now - seen <= Duration.toMillis(window)
    ),
    ...watched.map(({ runId }) => [runId, now] as const),
  ]);

const stalled = (state: State, now: number, deadlines: Deadlines) =>
  Option.match(state.lastOk, {
    onNone: () => now - state.spawnedAt > Duration.toMillis(deadlines.startup),
    onSome: (at) => now - at > Duration.toMillis(deadlines.stall),
  });

const fresh = (child: Subprocess, now: number, owed: ReadonlySet<string>) =>
  ({
    child,
    lastOk: Option.none(),
    origin: Option.none(),
    owed,
    spawnedAt: now,
    recent: new Map(),
  }) satisfies State;

export const superviseEve = (child: EveChild, deadlines = AGENT_DEADLINES) =>
  Effect.gen(function* () {
    const heard = (signal: EveSignal, spawned: Subprocess) =>
      Effect.runSync(
        Ref.update(state, (current) => {
          if (current.child !== spawned) {
            return current;
          }
          return "origin" in signal
            ? {
                ...current,
                lastOk: Option.some(Date.now()),
                origin: Option.some(signal.origin),
              }
            : {
                ...current,
                recent: new Map([
                  ...current.recent,
                  [signal.opened, Date.now()],
                ]),
              };
        })
      );
    const state: Ref.Ref<State> = yield* Ref.make<State>(
      fresh(child.spawn(heard), yield* Clock.currentTimeMillis, new Set())
    );

    const respawn = (current: State, now: number, owed: ReadonlySet<string>) =>
      Effect.suspend(() => {
        current.child.kill("SIGKILL");
        return Ref.set(state, fresh(child.spawn(heard), now, owed));
      });

    const settle = (origin: string, watched: readonly Watched[], now: number) =>
      Effect.gen(function* () {
        const current = yield* Ref.get(state);
        const overdue = overdueRuns(watched, now, deadlines);
        yield* Effect.forEach(
          new Set([...current.owed, ...overdue]),
          (runId) =>
            Effect.ignore(Effect.tryPromise(() => child.cancel(origin, runId))),
          { discard: true }
        );
        if (overdue.size > 0) {
          yield* Effect.logWarning(
            "ledger agent turn passed its deadline; cancelled it and restarted the agent"
          ).pipe(Effect.annotateLogs({ runs: [...overdue] }));
          return yield* respawn(current, now, new Set());
        }
        yield* Ref.set(state, {
          ...current,
          lastOk: Option.some(now),
          owed: new Set<string>(),
          recent: seenWithin(current.recent, watched, now, deadlines.turn),
        });
      });

    const restart = (now: number) =>
      Effect.gen(function* () {
        const current = yield* Ref.get(state);
        const runs = new Set(current.recent.keys());
        yield* Effect.logError(
          "ledger agent stopped answering; killed it and cancelled its open runs"
        ).pipe(Effect.annotateLogs({ runs: [...runs] }));
        yield* respawn(current, now, new Set([...current.owed, ...runs]));
      });

    const tick = Effect.gen(function* () {
      const { origin } = yield* Ref.get(state);
      const seen = yield* Option.match(origin, {
        onNone: () => Effect.succeedNone,
        onSome: (at) =>
          Effect.map(
            Effect.option(Effect.tryPromise(() => child.alive(at))),
            Option.map((watched) => ({ at, watched }))
          ),
      });
      const now = yield* Clock.currentTimeMillis;
      if (Option.isSome(seen)) {
        return yield* settle(seen.value.at, seen.value.watched, now);
      }
      if (stalled(yield* Ref.get(state), now, deadlines)) {
        yield* restart(now);
      }
    });

    yield* Effect.addFinalizer(() =>
      Effect.flatMap(Ref.get(state), ({ child: running }) =>
        Effect.promise(async () => {
          running.kill("SIGTERM");
          await Promise.race([
            running.exited,
            Bun.sleep(Duration.toMillis(deadlines.stall)),
          ]);
          running.kill("SIGKILL");
          return running.exited;
        })
      )
    );
    yield* tick.pipe(Effect.repeat(Schedule.spaced(PING)), Effect.forkScoped);
    return Effect.map(Ref.get(state), ({ origin }) => origin);
  });
