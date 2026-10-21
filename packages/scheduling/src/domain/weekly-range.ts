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

const localDates = (window: Interval, timeZone: string) => {
  const dates: LocalDate[] = [];
  let date: LocalDate = localDateTime(
    new Date(window.start - 24 * 60 * MINUTE),
    timeZone
  );
  while (at(date, 0, timeZone) < window.end) {
    dates.push(date);
    date = addDays(date, 1);
  }
  return dates;
};

export const expandWeekly = (
  ranges: readonly WeeklyRange[],
  window: Interval,
  timeZone: string
): Interval[] =>
  merge(
    localDates(window, timeZone).flatMap((date) => {
      const day = WEEKDAYS[weekday(date)];
      return ranges
        .filter((range) => range.day === day)
        .map((range) => ({
          start: at(date, range.start, timeZone),
          end: at(
            range.end <= range.start ? addDays(date, 1) : date,
            range.end,
            timeZone
          ),
        }));
    })
  );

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
