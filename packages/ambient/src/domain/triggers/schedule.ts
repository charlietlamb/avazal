import { InvalidSchedule } from "@avazal/schema/ambient/triggers/errors";
import type { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import { Weekday } from "@avazal/schema/calendar/scheduling";
import { Cron, DateTime, Duration, Either, Hash } from "effect";

export const CATCH_UP_WINDOW = Duration.minutes(15);

const SPREAD_SECONDS = 60;

export type SlotDecision = "fire" | "skip";

const clockParts = (at: string) => {
  const [hours, minutes] = at.split(":").map(Number);
  return { hours: hours ?? 0, minutes: minutes ?? 0 };
};

export const dayIndex = (day: Weekday) => Weekday.literals.indexOf(day);

export const cronOf = (when: ScheduleWhen, zone: DateTime.TimeZone) => {
  const { hours, minutes } = clockParts(when.at);
  return Cron.make({
    minutes: [minutes],
    hours: [hours],
    days: [],
    months: [],
    weekdays: when.days.map(dayIndex),
    tz: zone,
  });
};

const lastInstantOfDay = (date: Date, zone: DateTime.TimeZone) =>
  DateTime.unsafeMakeZoned(date, { timeZone: zone }).pipe(
    DateTime.startOf("day"),
    DateTime.add({ days: 1 }),
    DateTime.subtract({ millis: 1 }),
    DateTime.toDateUtc
  );

const cronAfter = (cron: Cron.Cron, zone: DateTime.TimeZone, after: Date) => {
  const candidate = Cron.next(cron, after);
  return candidate > after
    ? candidate
    : Cron.next(cron, lastInstantOfDay(after, zone));
};

export const nextSlot = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  after: Date
): Either.Either<Date, InvalidSchedule> =>
  Either.try({
    try: () => cronAfter(cronOf(when, zone), zone, after),
    catch: () =>
      new InvalidSchedule({ message: "This schedule has no next time." }),
  });

export const slotDecision = (
  slot: Date,
  now: Date,
  catchup: Duration.Duration
): SlotDecision =>
  now.getTime() - slot.getTime() > Duration.toMillis(catchup) ? "skip" : "fire";

export const spreadSeconds = (triggerId: string) =>
  Math.abs(Hash.string(triggerId)) % SPREAD_SECONDS;
