import { tz } from "@date-fns/tz";
import {
  differenceInCalendarDays,
  format,
  isSameDay,
  isSameMonth,
  isSameYear,
} from "date-fns";

const zoned = (timeZone: string | undefined) => ({
  in: timeZone === undefined ? undefined : tz(timeZone),
});

export const formatIn = (
  at: Date | number,
  pattern: string,
  timeZone?: string
) => format(at, pattern, zoned(timeZone));

export const clock24 = (at: Date | number, timeZone?: string) =>
  formatIn(at, "HH:mm", timeZone);

export const clock12 = (at: Date | number, timeZone?: string) =>
  formatIn(at, "h:mm a", timeZone);

export const sameDayIn = (left: Date, right: Date, timeZone?: string) =>
  isSameDay(left, right, zoned(timeZone));

export const sameMonthIn = (left: Date, right: Date, timeZone?: string) =>
  isSameMonth(left, right, zoned(timeZone));

export const sameYearIn = (left: Date, right: Date, timeZone?: string) =>
  isSameYear(left, right, zoned(timeZone));

export const dayOffset = (at: Date, now: Date, timeZone?: string) =>
  differenceInCalendarDays(at, now, zoned(timeZone));

const NEAR_DAYS = new Map([
  [-1, "Yesterday"],
  [0, "Today"],
  [1, "Tomorrow"],
]);

export const nearDay = (at: Date, now: Date, timeZone?: string) =>
  NEAR_DAYS.get(dayOffset(at, now, timeZone)) ?? null;

const TWELVE_HOUR_CYCLES = new Set(["h11", "h12"]);

export const localeUsesTwelveHourClock = () =>
  TWELVE_HOUR_CYCLES.has(
    new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions()
      .hourCycle ?? "h23"
  );

export function formatDate(value: string | Date) {
  return format(new Date(value), "d MMM yyyy");
}
