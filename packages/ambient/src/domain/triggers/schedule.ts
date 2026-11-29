import { DateTime, Duration, Effect, Hash, Option } from "effect";

export const CATCH_UP_WINDOW = Duration.minutes(15);

const UTC = DateTime.zoneUnsafeMakeNamed("UTC");

export const scheduleZone = (name: string | null) =>
  Option.fromNullable(name).pipe(
    Option.flatMap(DateTime.zoneMakeNamed),
    Option.filter((zone) => DateTime.zoneToString(zone) === name),
    Option.match({
      onSome: Effect.succeed,
      onNone: () =>
        Effect.logWarning("schedule zone unknown, using UTC").pipe(
          Effect.annotateLogs({ zone: name ?? "null" }),
          Effect.as(UTC)
        ),
    })
  );

const SPREAD_SECONDS = 60;

export type SlotDecision = "fire" | "skip";

export const slotDecision = (
  slot: Date,
  now: Date,
  catchup: Duration.Duration
): SlotDecision =>
  now.getTime() - slot.getTime() > Duration.toMillis(catchup) ? "skip" : "fire";

export const spreadSeconds = (triggerId: string) =>
  Math.abs(Hash.string(triggerId)) % SPREAD_SECONDS;

export const sendAt = (triggerId: string, slot: Date) =>
  slot.getTime() +
  Duration.toMillis(Duration.seconds(spreadSeconds(triggerId)));
