import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Random,
  Ref,
  STM,
  TRef,
} from "effect";

export interface SlackPacingConfig {
  readonly interval: Duration.DurationInput;
  readonly jitter: Duration.DurationInput;
}

const DEFAULT_PACING: SlackPacingConfig = {
  interval: Duration.seconds(1),
  jitter: Duration.seconds(2),
};

export class SlackPriority extends Context.Reference<SlackPriority>()(
  "@avazal/desktop/SlackPriority",
  { defaultValue: () => 0 }
) {}

interface Ticket {
  readonly priority: number;
  readonly seq: number;
}

interface Gate {
  readonly busy: boolean;
  readonly waiting: readonly Ticket[];
}

interface Timing {
  readonly cooldownUntil: number;
  readonly nextAt: number;
}

const OPEN: Gate = { busy: false, waiting: [] };
const FRESH: Timing = { cooldownUntil: 0, nextAt: 0 };

const before = (a: Ticket, b: Ticket) =>
  a.priority < b.priority || (a.priority === b.priority && a.seq < b.seq);

const insert = (waiting: readonly Ticket[], ticket: Ticket) => {
  const at = waiting.findIndex((other) => before(ticket, other));
  return at === -1
    ? [...waiting, ticket]
    : [...waiting.slice(0, at), ticket, ...waiting.slice(at)];
};

const without = (waiting: readonly Ticket[], ticket: Ticket) =>
  waiting.filter((other) => other.seq !== ticket.seq);

export class SlackPacer extends Context.Tag("@avazal/desktop/SlackPacer")<
  SlackPacer,
  {
    readonly coolDown: (
      teamId: string,
      retryAfterMs: number
    ) => Effect.Effect<void>;
    readonly paced: <A, E, R>(
      teamId: string,
      effect: Effect.Effect<A, E, R>
    ) => Effect.Effect<A, E, R>;
    readonly ready: (teamId: string) => Effect.Effect<void>;
  }
>() {}

export const slackPacerLayer = (config: SlackPacingConfig) =>
  Layer.effect(
    SlackPacer,
    Effect.gen(function* () {
      const intervalMs = Duration.toMillis(config.interval);
      const jitterMs = Duration.toMillis(config.jitter);
      const gates = yield* STM.commit(
        TRef.make<ReadonlyMap<string, Gate>>(new Map())
      );
      const timings = yield* Ref.make<ReadonlyMap<string, Timing>>(new Map());
      const seq = yield* Ref.make(0);

      const updateGate = (teamId: string, update: (gate: Gate) => Gate) =>
        TRef.update(gates, (all) =>
          new Map(all).set(teamId, update(all.get(teamId) ?? OPEN))
        );

      const join = (teamId: string, ticket: Ticket) =>
        STM.commit(
          updateGate(teamId, (gate) => ({
            ...gate,
            waiting: insert(gate.waiting, ticket),
          }))
        );

      const take = (teamId: string, ticket: Ticket) =>
        STM.commit(
          TRef.get(gates).pipe(
            STM.flatMap((all) => {
              const gate = all.get(teamId) ?? OPEN;
              return gate.busy || gate.waiting[0]?.seq !== ticket.seq
                ? STM.retry
                : updateGate(teamId, (current) => ({
                    busy: true,
                    waiting: without(current.waiting, ticket),
                  }));
            })
          )
        );

      const leave = (teamId: string, ticket: Ticket) =>
        STM.commit(
          updateGate(teamId, (gate) => ({
            ...gate,
            waiting: without(gate.waiting, ticket),
          }))
        );

      const free = (teamId: string) =>
        STM.commit(updateGate(teamId, (gate) => ({ ...gate, busy: false })));

      const timingOf = (teamId: string) =>
        Effect.map(Ref.get(timings), (all) => all.get(teamId) ?? FRESH);

      const setTiming = (teamId: string, update: (timing: Timing) => Timing) =>
        Ref.update(timings, (all) =>
          new Map(all).set(teamId, update(all.get(teamId) ?? FRESH))
        );

      const jitter =
        jitterMs > 0
          ? Effect.flatMap(Random.nextIntBetween(0, jitterMs + 1), (ms) =>
              Effect.sleep(Duration.millis(ms))
            )
          : Effect.void;

      const waitUntil = (teamId: string, spaced: boolean) =>
        Effect.gen(function* () {
          let cooled = false;
          while (true) {
            const timing = yield* timingOf(teamId);
            const now = yield* Clock.currentTimeMillis;
            const until = Math.max(
              timing.cooldownUntil,
              spaced ? timing.nextAt : 0
            );
            if (until <= now) {
              break;
            }
            cooled = cooled || timing.cooldownUntil > now;
            yield* Effect.sleep(Duration.millis(until - now));
          }
          if (cooled) {
            yield* jitter;
          }
        });

      const ready = (teamId: string) =>
        waitUntil(teamId, false).pipe(Effect.withSpan("SlackPacer.ready"));

      const coolDown = (teamId: string, retryAfterMs: number) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          setTiming(teamId, (timing) => ({
            ...timing,
            cooldownUntil: Math.max(timing.cooldownUntil, now + retryAfterMs),
          }))
        ).pipe(Effect.withSpan("SlackPacer.coolDown"));

      const space = (teamId: string) =>
        Effect.zipRight(
          waitUntil(teamId, true),
          Effect.flatMap(Clock.currentTimeMillis, (now) =>
            setTiming(teamId, (timing) => ({
              ...timing,
              nextAt: now + intervalMs,
            }))
          )
        );

      const paced = <A, E, R>(teamId: string, effect: Effect.Effect<A, E, R>) =>
        Effect.gen(function* () {
          const ticket: Ticket = {
            priority: yield* SlackPriority,
            seq: yield* Ref.getAndUpdate(seq, (n) => n + 1),
          };
          return yield* Effect.uninterruptibleMask((restore) =>
            join(teamId, ticket).pipe(
              Effect.zipRight(
                restore(take(teamId, ticket)).pipe(
                  Effect.onInterrupt(() => leave(teamId, ticket))
                )
              ),
              Effect.zipRight(
                restore(Effect.zipRight(space(teamId), effect)).pipe(
                  Effect.ensuring(free(teamId))
                )
              )
            )
          );
        }).pipe(Effect.withSpan("SlackPacer.paced"));

      return SlackPacer.of({ coolDown, paced, ready });
    })
  );

export const SlackPacerLive = slackPacerLayer(DEFAULT_PACING);
