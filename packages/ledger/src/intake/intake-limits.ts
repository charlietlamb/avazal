import { Config, Context, Duration, Layer } from "effect";

export class IntakeLimits extends Context.Tag("@avazal/ledger/IntakeLimits")<
  IntakeLimits,
  {
    readonly deliveryBytes: number;
    readonly eventsPerSecond: number;
    readonly eventBurst: number;
    readonly sourcesPerOrg: number;
    readonly sourcesPerKeyPerDay: number;
    readonly dedupeWindow: Duration.Duration;
    readonly lease: Duration.Duration;
    readonly maxAttempts: number;
    readonly sweepEvery: Duration.Duration;
  }
>() {}

const int = (name: string, fallback: number) =>
  Config.integer(name).pipe(Config.withDefault(fallback));

export const IntakeLimitsLive = Layer.effect(
  IntakeLimits,
  Config.all({
    deliveryBytes: int("LEDGER_DELIVERY_BYTES", 1_048_576),
    eventsPerSecond: int("LEDGER_EVENTS_PER_SECOND", 20),
    eventBurst: int("LEDGER_EVENT_BURST", 500),
    sourcesPerOrg: int("LEDGER_SOURCES_PER_ORG", 50),
    sourcesPerKeyPerDay: int("LEDGER_SOURCES_PER_KEY_PER_DAY", 10),
    dedupeWindow: Config.succeed(Duration.days(7)),
    lease: Config.succeed(Duration.minutes(2)),
    maxAttempts: int("LEDGER_DELIVERY_ATTEMPTS", 5),
    sweepEvery: int("LEDGER_SWEEP_SECONDS", 30).pipe(
      Config.map(Duration.seconds)
    ),
  })
);
