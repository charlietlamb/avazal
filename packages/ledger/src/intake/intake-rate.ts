import {
  Clock,
  Context,
  Duration,
  Effect,
  HashMap,
  Layer,
  Option,
  Ref,
  Schedule,
} from "effect";
import { RateLimited } from "./intake-errors";
import { IntakeLimits } from "./intake-limits";

interface Bucket {
  readonly at: number;
  readonly tokens: number;
}

export class IntakeRate extends Context.Tag("@avazal/ledger/IntakeRate")<
  IntakeRate,
  {
    readonly take: (
      orgId: string,
      events: number
    ) => Effect.Effect<void, RateLimited>;
  }
>() {}

export const DOOR_CHARGE = 1;

const untilRefilled = Schedule.identity<RateLimited>().pipe(
  Schedule.addDelay((limited) => Duration.seconds(limited.retryAfterSeconds))
);

export const awaitRate = (
  rate: typeof IntakeRate.Service,
  orgId: string,
  events: number
) =>
  events <= 0
    ? Effect.void
    : rate.take(orgId, events).pipe(Effect.retry(untilRefilled), Effect.orDie);

export const IntakeRateLive = Layer.effect(
  IntakeRate,
  Effect.gen(function* () {
    const { eventsPerSecond, eventBurst } = yield* IntakeLimits;
    const buckets = yield* Ref.make(HashMap.empty<string, Bucket>());
    const refill = (bucket: Bucket, now: number) =>
      Math.min(
        eventBurst,
        bucket.tokens + ((now - bucket.at) / 1000) * eventsPerSecond
      );

    return IntakeRate.of({
      take: (orgId, events) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          Ref.modify(buckets, (all) => {
            const held = Option.match(HashMap.get(all, orgId), {
              onNone: () => eventBurst,
              onSome: (bucket) => refill(bucket, now),
            });
            const left = held - events;
            const next = left >= 0 ? left : held;
            return [
              left >= 0
                ? Option.none()
                : Option.some(Math.ceil(-left / eventsPerSecond)),
              HashMap.set(all, orgId, { at: now, tokens: next }),
            ];
          })
        ).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.void,
              onSome: (retryAfterSeconds) =>
                Effect.fail(new RateLimited({ retryAfterSeconds })),
            })
          )
        ),
    });
  })
);
