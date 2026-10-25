import { chatClock } from "@/chat/chat-time";
import {
  daysBetween,
  zoneOffsetMinutes,
} from "@/components/chat/status/zoned-time";

const HOUR_MINUTES = 60;

const dateLabel = new Map<string, Intl.DateTimeFormat>();

const shortDate = (at: Date, timeZone: string) => {
  const cached =
    dateLabel.get(timeZone) ??
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  dateLabel.set(timeZone, cached);
  return cached.format(at);
};

export const untilLabel = (until: Date, now: Date, timeZone: string) => {
  const days = daysBetween(now, until, timeZone);
  if (days <= 0) {
    return `until ${chatClock(until, timeZone)}`;
  }
  if (days === 1) {
    return "until tomorrow";
  }
  return `until ${shortDate(until, timeZone)}`;
};

const hoursText = (minutes: number) => {
  const hours = minutes / HOUR_MINUTES;
  const rounded = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return hours === 1 ? "1 hour" : `${rounded} hours`;
};

export const offsetLabel = (now: Date, theirZone: string, myZone: string) => {
  const difference =
    zoneOffsetMinutes(now, theirZone) - zoneOffsetMinutes(now, myZone);
  if (difference === 0) {
    return "Same time as you";
  }
  return difference > 0
    ? `${hoursText(difference)} ahead of you`
    : `${hoursText(-difference)} behind you`;
};

export const zoneCity = (timeZone: string) =>
  (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
