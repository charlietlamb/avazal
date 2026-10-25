import { localDateTime } from "@avazal/schema/zoned-time";
import { agoLabel, chatDay } from "@/chat/chat-time";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const WEEK_DAYS = 7;

const formatters = new Map<string, Intl.DateTimeFormat>();

const format = (
  at: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string
) => {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  const cached =
    formatters.get(key) ??
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
  formatters.set(key, cached);
  return cached.format(at);
};

const clock = (at: Date, timeZone: string) =>
  format(at, { hour: "2-digit", minute: "2-digit", hour12: false }, timeZone);

const dayDistance = (at: Date, now: Date, timeZone: string) => {
  const target = localDateTime(at, timeZone);
  const today = localDateTime(now, timeZone);
  return Math.round(
    (Date.UTC(target.year, target.month - 1, target.day) -
      Date.UTC(today.year, today.month - 1, today.day)) /
      DAY_MS
  );
};

const dayPart = (at: Date, now: Date, timeZone: string) => {
  const distance = dayDistance(at, now, timeZone);
  if (distance === 0) {
    return "Today";
  }
  if (distance === 1) {
    return "Tomorrow";
  }
  if (distance === -1) {
    return "Yesterday";
  }
  return Math.abs(distance) < WEEK_DAYS
    ? format(at, { weekday: "short" }, timeZone)
    : format(at, { day: "numeric", month: "short" }, timeZone);
};

export const dayClock = (at: Date, now: Date, timeZone: string) =>
  `${dayPart(at, now, timeZone)} ${clock(at, timeZone)}`;

export const draftAge = (at: Date, now: Date, timeZone: string) =>
  dayDistance(at, now, timeZone) === 0
    ? agoLabel(at, now)
    : chatDay(at, now, timeZone);
