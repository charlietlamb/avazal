import { formatInZone, inZone } from "@avazal/search/time/format-date";
import {
  differenceInCalendarDays,
  isSameDay,
  isSameMonth,
  isSameYear,
} from "date-fns";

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
  const label = formatInZone(
    Date.UTC(day.year, day.month - 1, day.day),
    pattern,
    "UTC"
  );
  localDayLabels.set(key, label);
  return label;
};

export const sameDayIn = (left: Date, right: Date, timeZone?: string) =>
  isSameDay(left, right, inZone(timeZone));

export const sameMonthIn = (left: Date, right: Date, timeZone?: string) =>
  isSameMonth(left, right, inZone(timeZone));

export const sameYearIn = (left: Date, right: Date, timeZone?: string) =>
  isSameYear(left, right, inZone(timeZone));

export const dayOffset = (at: Date, now: Date, timeZone?: string) =>
  differenceInCalendarDays(at, now, inZone(timeZone));

const NEAR_DAYS = new Map([
  [-1, "Yesterday"],
  [0, "Today"],
  [1, "Tomorrow"],
]);

export const nearDay = (at: Date, now: Date, timeZone?: string) =>
  NEAR_DAYS.get(dayOffset(at, now, timeZone)) ?? null;
