import { dayLabel, dayLabelKey } from "@/mail/mail-time";

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;
const WEEK_DAYS = 6;

const formatters = new Map<string, Intl.DateTimeFormat>();

const format = (
  at: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined
) => {
  const key = `${timeZone ?? ""}|${JSON.stringify(options)}`;
  const cached =
    formatters.get(key) ??
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
  formatters.set(key, cached);
  return cached.format(at);
};

const sameDay = (left: Date, right: Date, timeZone: string | undefined) =>
  dayLabelKey(left, timeZone) === dayLabelKey(right, timeZone);

export const chatClock = (at: Date, timeZone?: string) =>
  format(at, { hour: "2-digit", minute: "2-digit", hour12: false }, timeZone);

export const chatDay = (at: Date, now: Date, timeZone?: string) =>
  dayLabel(at, now, timeZone);

export const chatDayKey = (at: Date, timeZone?: string) =>
  dayLabelKey(at, timeZone);

export const sidebarTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDay(at, now, timeZone)) {
    return chatClock(at, timeZone);
  }
  return now.getTime() - at.getTime() <
    WEEK_DAYS * DAY_HOURS * HOUR_MINUTES * MINUTE_MS
    ? format(at, { weekday: "short" }, timeZone)
    : format(at, { month: "short", day: "numeric" }, timeZone);
};

export const stampTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDay(at, now, timeZone)) {
    return chatClock(at, timeZone);
  }
  return `${chatDay(at, now, timeZone)} ${chatClock(at, timeZone)}`;
};

export const activityTime = (at: Date, now: Date, timeZone?: string) =>
  sameDay(at, now, timeZone)
    ? chatClock(at, timeZone)
    : format(at, { weekday: "short" }, timeZone);

export const agoLabel = (at: Date, now: Date) => {
  const minutes = Math.max(
    0,
    Math.round((now.getTime() - at.getTime()) / MINUTE_MS)
  );
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < HOUR_MINUTES) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / HOUR_MINUTES);
  if (hours < DAY_HOURS) {
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const days = Math.round(hours / DAY_HOURS);
  return days === 1 ? "1 day ago" : `${days} days ago`;
};
