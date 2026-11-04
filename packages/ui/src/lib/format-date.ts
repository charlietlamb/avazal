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

export interface LocalDay {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

const localDayLabels = new Map<string, string>();

export const formatLocalDay = (day: LocalDay, pattern: string) => {
  const key = `${day.year}-${day.month}-${day.day} ${pattern}`;
  const known = localDayLabels.get(key);
  if (known !== undefined) {
    return known;
  }
  const label = formatIn(
    Date.UTC(day.year, day.month - 1, day.day),
    pattern,
    "UTC"
  );
  localDayLabels.set(key, label);
  return label;
};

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
