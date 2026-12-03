import { plural } from "@avazal/ui/lib/text/plural";
import {
  dayOffset,
  formatIn,
  sameDayIn,
} from "@avazal/ui/lib/time/format-date";
import {
  clock12,
  dayMonth,
  longDate,
  weekStamp,
} from "@avazal/ui/lib/time/time-label";

export const listTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone) ? clock12(at, timeZone) : dayMonth(at, timeZone);

export const messageTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? `Today ${clock12(at, timeZone)}`
    : dayMonth(at, timeZone);

export const personTime = (at: Date, now: Date, timeZone?: string) =>
  weekStamp(at, now, timeZone);

export const expandedTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDayIn(at, now, timeZone)) {
    return clock12(at, timeZone);
  }
  const day =
    dayOffset(at, now, timeZone) === -1
      ? "Yesterday"
      : longDate(at, now, timeZone);
  return `${day}, ${clock12(at, timeZone)}`;
};

const DAY_HOURS = 24;
const HOURS_SHOWN_AS_DAYS = 20;

const typicalReplySpan = (hours: number) =>
  hours < HOURS_SHOWN_AS_DAYS
    ? { unit: "hour" as const, count: Math.max(1, Math.round(hours)) }
    : {
        unit: "day" as const,
        count: Math.max(1, Math.round(hours / DAY_HOURS)),
      };

export const typicalReply = (hours: number | null) => {
  if (hours === null) {
    return null;
  }
  if (hours < 1) {
    return "usually replies within an hour";
  }
  const { unit, count } = typicalReplySpan(hours);
  if (unit === "hour") {
    return `usually replies within ${plural(count, "hour")}`;
  }
  return count === 1
    ? "usually replies within a day"
    : `usually replies within ${count} days`;
};
