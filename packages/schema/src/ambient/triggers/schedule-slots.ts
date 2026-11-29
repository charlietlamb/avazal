import { Array as Arr, Cron, DateTime, Duration, Either, Option } from "effect";
import { Weekday } from "../../calendar/scheduling";
import { InvalidSchedule } from "./errors";
import type { ScheduleWhen } from "./trigger";

const clockParts = (at: string) => {
  const [hours, minutes] = at.split(":").map(Number);
  return { hours: hours ?? 0, minutes: minutes ?? 0 };
};

const dayIndex = (day: Weekday) => Weekday.literals.indexOf(day);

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

const noNextSlot = () =>
  new InvalidSchedule({ message: "This schedule has no next time." });

const noEarlierSlot = () =>
  new InvalidSchedule({ message: "This schedule has no earlier time." });

export const nextSlot = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  after: Date
): Either.Either<Date, InvalidSchedule> =>
  Either.try({
    try: () => cronAfter(cronOf(when, zone), zone, after),
    catch: noNextSlot,
  });

export const nextSlots = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  after: Date,
  count: number
): Either.Either<readonly Date[], InvalidSchedule> =>
  Either.try({
    try: () => {
      const cron = cronOf(when, zone);
      return Arr.unfold({ from: after, left: count }, ({ from, left }) => {
        if (left <= 0) {
          return Option.none();
        }
        const slot = cronAfter(cron, zone, from);
        return Option.some([slot, { from: slot, left: left - 1 }] as const);
      });
    },
    catch: noNextSlot,
  });

const SLOT_LOOKBACK = Duration.days(8);

export const previousSlot = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  before: Date
): Either.Either<Date, InvalidSchedule> =>
  Either.try({
    try: () => {
      const cron = cronOf(when, zone);
      const from = new Date(
        before.getTime() - Duration.toMillis(SLOT_LOOKBACK)
      );
      return Arr.last(
        Arr.unfold(cronAfter(cron, zone, from), (slot) =>
          slot < before
            ? Option.some([slot, cronAfter(cron, zone, slot)] as const)
            : Option.none()
        )
      );
    },
    catch: noEarlierSlot,
  }).pipe(Either.flatMap(Either.fromOption(noEarlierSlot)));
