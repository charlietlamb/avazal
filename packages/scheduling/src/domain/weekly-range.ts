import {
  addDays,
  type LocalDate,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/zoned-time";
import { type Interval, MINUTE, merge } from "./interval";

export const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export interface WeeklyRange {
  readonly day: Weekday;
  readonly end: number;
  readonly start: number;
}

export const DEFAULT_WORKING_HOURS: readonly WeeklyRange[] = WEEKDAYS.slice(
  1,
  6
).map((day) => ({ day, start: 9 * 60, end: 17 * 60 }));

export const weekdayOf = (at: number, timeZone: string): Weekday =>
  WEEKDAYS[weekday(localDateTime(new Date(at), timeZone))] ?? "sunday";

const at = (date: LocalDate, minutes: number, timeZone: string) =>
  zonedInstant(
    { ...date, hour: Math.floor(minutes / 60), minute: minutes % 60 },
    timeZone
  ).getTime();

const DAY = 24 * 60 * MINUTE;

interface Day {
  readonly date: LocalDate;
  readonly length: number;
  readonly midnight: number;
}

const localDays = (window: Interval, timeZone: string) => {
  const days: Day[] = [];
  let date: LocalDate = localDateTime(new Date(window.start - DAY), timeZone);
  let midnight = at(date, 0, timeZone);
  while (days.length === 0 || midnight < window.end + DAY) {
    const next = addDays(date, 1);
    const nextMidnight = at(next, 0, timeZone);
    days.push({ date, length: nextMidnight - midnight, midnight });
    date = next;
    midnight = nextMidnight;
  }
  return days;
};

const startOf = (day: Day, minutes: number, timeZone: string) =>
  day.length === DAY
    ? day.midnight + minutes * MINUTE
    : at(day.date, minutes, timeZone);

const endOf = (day: Day, minutes: number, timeZone: string) => {
  const first = startOf(day, minutes, timeZone);
  if (day.length <= DAY) {
    return first;
  }
  const wall = (instant: number) =>
    JSON.stringify(localDateTime(new Date(instant), timeZone));
  const repeat = [60, 30]
    .map((shift) => first + shift * MINUTE)
    .find((candidate) => wall(candidate) === wall(first));
  return repeat ?? first;
};

export const expandWeekly = (
  ranges: readonly WeeklyRange[],
  window: Interval,
  timeZone: string
): Interval[] => {
  const days = localDays(window, timeZone);
  return merge(
    days.flatMap((day, index) => {
      const name = WEEKDAYS[weekday(day.date)];
      return ranges
        .filter((range) => range.day === name)
        .map((range) => {
          const endDay = range.end <= range.start ? days[index + 1] : day;
          return {
            start: startOf(day, range.start, timeZone),
            end: endDay
              ? endOf(endDay, range.end, timeZone)
              : at(addDays(day.date, 1), range.end, timeZone),
          };
        });
    })
  );
};

export const wholeDays = (
  days: readonly Weekday[],
  window: Interval,
  timeZone: string
): Interval[] =>
  expandWeekly(
    days.map((day) => ({ day, start: 0, end: 0 })),
    window,
    timeZone
  );
