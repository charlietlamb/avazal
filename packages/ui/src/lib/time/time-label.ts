import { formatInZone } from "@avazal/contracts/time/format-date";
import { plural } from "@avazal/ui/lib/text/plural";
import {
  nearDay,
  sameDayIn,
  sameMonthIn,
  sameYearIn,
} from "@avazal/ui/lib/time/format-date";
import { formatDistanceStrict } from "date-fns";

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;
const DAY_MS = DAY_HOURS * HOUR_MINUTES * MINUTE_MS;
const WEEK_DAYS = 6;

export const clock = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "h:mm", timeZone);

export const clock12 = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "h:mm a", timeZone);

export const clock24 = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "HH:mm", timeZone);

export const weekday = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "EEE", timeZone);

export const weekdayName = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "EEEE", timeZone);

export const dayMonth = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "d MMM", timeZone);

export const monthDay = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "MMM d", timeZone);

export const weekdayDate = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "EEE d MMM", timeZone);

export const weekdayClock = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "EEE h:mm a", timeZone);

export const shortDate = (value: string | Date) =>
  formatInZone(new Date(value), "d MMM yyyy");

export const fullDate = (at: Date | number, timeZone?: string) =>
  formatInZone(at, "d MMMM yyyy", timeZone);

export const longDate = (at: Date, now: Date, timeZone?: string) =>
  formatInZone(
    at,
    sameYearIn(at, now, timeZone) ? "EEEE do MMMM" : "EEEE do MMMM yyyy",
    timeZone
  );

export const dayLabel = (at: Date, now: Date, timeZone?: string) =>
  nearDay(at, now, timeZone) ?? longDate(at, now, timeZone);

const dayKeyFormats = new Map<string, Intl.DateTimeFormat>();

const dayKeyFormat = (timeZone: string) => {
  const known = dayKeyFormats.get(timeZone);
  if (known !== undefined) {
    return known;
  }
  const made = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "numeric",
    timeZone,
    year: "numeric",
  });
  dayKeyFormats.set(timeZone, made);
  return made;
};

export const dayKey = (at: Date, timeZone?: string) =>
  timeZone === undefined
    ? `${at.getMonth() + 1}/${at.getDate()}/${at.getFullYear()}`
    : dayKeyFormat(timeZone).format(at);

export const weekStamp = (at: Date, now: Date, timeZone?: string) => {
  if (sameDayIn(at, now, timeZone)) {
    return clock12(at, timeZone);
  }
  return now.getTime() - at.getTime() < WEEK_DAYS * DAY_MS
    ? weekday(at, timeZone)
    : dayMonth(at, timeZone);
};

const minutesApart = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / MINUTE_MS);

const hoursOf = (minutes: number) => Math.round(minutes / HOUR_MINUTES);

export const ago = (at: Date, now: Date) => {
  const minutes = Math.max(0, minutesApart(at, now));
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < HOUR_MINUTES) {
    return `${minutes} min ago`;
  }
  const hours = hoursOf(minutes);
  if (hours < DAY_HOURS) {
    return `${plural(hours, "hour")} ago`;
  }
  return `${plural(Math.round(hours / DAY_HOURS), "day")} ago`;
};

export const timeUntil = (at: Date, now: Date, timeZone?: string) => {
  if (!sameDayIn(at, now, timeZone) || at <= now) {
    return null;
  }
  const minutes = minutesApart(now, at);
  if (minutes < HOUR_MINUTES) {
    return `In ${minutes} min`;
  }
  return `In ${plural(hoursOf(minutes), "hour")}`;
};

const ABBREVIATED = /^(\d+)\s(\w)\w*$/;

export const shortAge = (value: Date | string, now: Date) =>
  formatDistanceStrict(new Date(value), now).replace(ABBREVIATED, "$1$2");

export const daysBetween = (from: Date, to: Date) =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));

export const dayRange = (from: Date, to: Date, timeZone?: string) => {
  const end = formatInZone(to, "do MMMM", timeZone);
  if (sameDayIn(from, to, timeZone)) {
    return end;
  }
  const start = formatInZone(
    from,
    sameMonthIn(from, to, timeZone) ? "do" : "do MMMM",
    timeZone
  );
  return `${start} – ${end}`;
};

const wallTime = (hour: number, minute = 0) =>
  new Date(2000, 0, 1, hour, minute);

export const wallClock = (value: string) => {
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  return clock12(wallTime(hour, minute));
};

export const hourLabel = (hour: number) => formatInZone(wallTime(hour), "h a");
