import { pluralForm } from "@avazal/ui/lib/text/plural";
import { dayOffset } from "@avazal/ui/lib/time/format-date";
import { clock12, weekdayDate } from "@avazal/ui/lib/time/time-label";
import { tzOffset } from "@date-fns/tz";

const HOUR_MINUTES = 60;

export const untilLabel = (until: Date, now: Date, timeZone: string) => {
  const days = dayOffset(until, now, timeZone);
  if (days <= 0) {
    return `until ${clock12(until, timeZone)}`;
  }
  if (days === 1) {
    return "until tomorrow";
  }
  return `until ${weekdayDate(until, timeZone)}`;
};

const hoursText = (minutes: number) => {
  const hours = minutes / HOUR_MINUTES;
  const rounded = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return `${rounded} ${pluralForm(hours, "hour")}`;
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
