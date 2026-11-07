import { dayOffset, nearDay } from "@avazal/ui/lib/time/format-date";
import {
  ago,
  clock12,
  dayLabel,
  dayMonth,
  weekday,
} from "@avazal/ui/lib/time/time-label";

const WEEK_DAYS = 7;

const dayPart = (at: Date, now: Date, timeZone: string) => {
  const near = nearDay(at, now, timeZone);
  if (near !== null) {
    return near;
  }
  return Math.abs(dayOffset(at, now, timeZone)) < WEEK_DAYS
    ? weekday(at, timeZone)
    : dayMonth(at, timeZone);
};

export const dayClock = (at: Date, now: Date, timeZone: string) =>
  `${dayPart(at, now, timeZone)} ${clock12(at, timeZone)}`;

export const draftAge = (at: Date, now: Date, timeZone: string) =>
  dayOffset(at, now, timeZone) === 0
    ? ago(at, now)
    : dayLabel(at, now, timeZone);
