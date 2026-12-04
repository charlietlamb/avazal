import { formatInZone } from "@avazal/contracts/time/format-date";
import { dayOffset, sameDayIn } from "@avazal/ui/lib/time/format-date";
import { clock12, weekdayClock } from "@avazal/ui/lib/time/time-label";

const day = (at: Date, timeZone: string) =>
  formatInZone(at, "EEE, MMM d", timeZone);

const RELATIVE_DAYS = new Map([
  [0, "today"],
  [1, "tomorrow"],
]);

const relativeDay = (at: Date, now: Date, timeZone: string) =>
  RELATIVE_DAYS.get(dayOffset(at, now, timeZone)) ?? day(at, timeZone);

export const scheduledFor = (at: Date, now: Date, timeZone: string) =>
  `${relativeDay(at, now, timeZone)} at ${clock12(at, timeZone)}`;

export const presetTime = (at: Date, now: Date, timeZone: string) =>
  sameDayIn(at, now, timeZone)
    ? clock12(at, timeZone)
    : weekdayClock(at, timeZone);
