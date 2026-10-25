import { dayOffset, formatIn } from "@avazal/ui/lib/format-date";
import { tzOffset } from "@date-fns/tz";
import { chatClock } from "@/chat/chat-time";

const HOUR_MINUTES = 60;

export const untilLabel = (until: Date, now: Date, timeZone: string) => {
  const days = dayOffset(until, now, timeZone);
  if (days <= 0) {
    return `until ${chatClock(until, timeZone)}`;
  }
  if (days === 1) {
    return "until tomorrow";
  }
  return `until ${formatIn(until, "EEE d MMM", timeZone)}`;
};

const hoursText = (minutes: number) => {
  const hours = minutes / HOUR_MINUTES;
  const rounded = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return hours === 1 ? "1 hour" : `${rounded} hours`;
};

export const offsetLabel = (now: Date, theirZone: string, myZone: string) => {
  const difference = tzOffset(theirZone, now) - tzOffset(myZone, now);
  if (difference === 0) {
    return "Same time as you";
  }
  return difference > 0
    ? `${hoursText(difference)} ahead of you`
    : `${hoursText(-difference)} behind you`;
};

export const zoneCity = (timeZone: string) =>
  (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
