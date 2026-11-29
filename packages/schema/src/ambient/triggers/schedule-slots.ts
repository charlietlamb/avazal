import { Array as Arr, DateTime, Either, Option } from "effect";
import { Weekday } from "../../calendar/scheduling";
import { InvalidSchedule } from "./errors";
import type { ScheduleWhen } from "./trigger";

const DAY_MILLIS = 86_400_000;
const SEARCH_DAYS = 15;

const clockParts = (at: string) => {
  const [hours, minutes] = at.split(":").map(Number);
  return { hours: hours ?? 0, minutes: minutes ?? 0 };
};

const calendarDayOf = (date: Date, zone: DateTime.TimeZone) => {
  const { year, month, day } = DateTime.toParts(
    DateTime.unsafeMakeZoned(date, { timeZone: zone })
  );
  return Date.UTC(year, month - 1, day);
};

const slotOn = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  calendarDay: number
): Option.Option<Date> => {
  const day = new Date(calendarDay);
  const weekday = Weekday.literals[day.getUTCDay()];
  if (weekday === undefined || !when.days.includes(weekday)) {
    return Option.none();
  }
  return DateTime.makeZoned(
    {
      year: day.getUTCFullYear(),
      month: day.getUTCMonth() + 1,
      day: day.getUTCDate(),
      ...clockParts(when.at),
    },
    { timeZone: zone, adjustForTimeZone: true }
  ).pipe(
    Option.map(DateTime.toDateUtc),
    Option.filter((slot) => calendarDayOf(slot, zone) === calendarDay)
  );
};

const slotsFrom = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  firstDay: number
) =>
  Arr.makeBy(SEARCH_DAYS, (index) => firstDay + index * DAY_MILLIS).flatMap(
    (calendarDay) => Option.toArray(slotOn(when, zone, calendarDay))
  );

const firstAfter = (when: ScheduleWhen, zone: DateTime.TimeZone, after: Date) =>
  Arr.findFirst(
    slotsFrom(when, zone, calendarDayOf(after, zone)),
    (slot) => slot > after
  );

const noNextSlot = () =>
  new InvalidSchedule({ message: "This schedule has no next time." });

const noEarlierSlot = () =>
  new InvalidSchedule({ message: "This schedule has no earlier time." });

export const nextSlot = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  after: Date
): Either.Either<Date, InvalidSchedule> =>
  Either.fromOption(firstAfter(when, zone, after), noNextSlot);

export const nextSlots = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  after: Date,
  count: number
): Either.Either<readonly Date[], InvalidSchedule> => {
  const slots = Arr.unfold({ from: after, left: count }, ({ from, left }) =>
    left <= 0
      ? Option.none()
      : Option.map(
          firstAfter(when, zone, from),
          (slot) => [slot, { from: slot, left: left - 1 }] as const
        )
  );
  return slots.length === Math.max(count, 0)
    ? Either.right(slots)
    : Either.left(noNextSlot());
};

export const previousSlot = (
  when: ScheduleWhen,
  zone: DateTime.TimeZone,
  before: Date
): Either.Either<Date, InvalidSchedule> =>
  Either.fromOption(
    Arr.findLast(
      slotsFrom(
        when,
        zone,
        calendarDayOf(before, zone) - (SEARCH_DAYS - 1) * DAY_MILLIS
      ),
      (slot) => slot < before
    ),
    noEarlierSlot
  );
