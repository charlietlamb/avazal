import { TZDate } from "@date-fns/tz";
import {
  addDays,
  format,
  formatDistance,
  isSameDay,
  isSameYear,
  isValid,
} from "date-fns";

const TOKEN =
  /\{(date_num|date|date_short|date_long|date_pretty|date_short_pretty|date_long_pretty|time|time_secs|ago)\}/g;

const PATTERN: Readonly<Record<string, string>> = {
  date_num: "yyyy-MM-dd",
  date: "d MMMM yyyy",
  date_long: "EEEE, d MMMM yyyy",
  time: "HH:mm",
  time_secs: "HH:mm:ss",
};

const PRETTY: Readonly<Record<string, string>> = {
  date_pretty: "date",
  date_short_pretty: "date_short",
  date_long_pretty: "date_long",
};

const shortDate = (at: Date, now: Date) =>
  format(at, isSameYear(at, now) ? "EEE d MMM" : "EEE, d MMM yyyy");

const relativeDay = (at: Date, now: Date) => {
  if (isSameDay(at, now)) {
    return "Today";
  }
  if (isSameDay(at, addDays(now, -1))) {
    return "Yesterday";
  }
  return isSameDay(at, addDays(now, 1)) ? "Tomorrow" : null;
};

const token = (name: string, at: Date, now: Date): string => {
  if (name === "ago") {
    return formatDistance(at, now, { addSuffix: true });
  }
  const pretty = PRETTY[name];
  if (pretty !== undefined) {
    return relativeDay(at, now) ?? token(pretty, at, now);
  }
  return name === "date_short"
    ? shortDate(at, now)
    : format(at, PATTERN[name] ?? PATTERN.date ?? "");
};

export const slackDate = (
  pattern: string,
  at: Date,
  now: Date,
  fallback: string,
  timeZone?: string
): string => {
  if (!isValid(at) || pattern.search(TOKEN) === -1) {
    return fallback;
  }
  const zoned = timeZone === undefined ? at : new TZDate(at, timeZone);
  const zonedNow = timeZone === undefined ? now : new TZDate(now, timeZone);
  return pattern.replace(TOKEN, (_, name: string) =>
    token(name, zoned, zonedNow)
  );
};
