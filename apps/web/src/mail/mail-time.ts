import { dayOffset, formatIn, sameDayIn } from "@avazal/ui/lib/format-date";
import { plural } from "@avazal/ui/lib/plural";
import {
  clock,
  clock12,
  longDate,
  type StampStyle,
  weekStamp,
} from "@avazal/ui/lib/time-label";

const MAIL_STAMP: StampStyle = { clock: "h:mm", day: "MMM d" };

export const listTime = (at: Date, now: Date, timeZone?: string) =>
  formatIn(
    at,
    sameDayIn(at, now, timeZone) ? MAIL_STAMP.clock : MAIL_STAMP.day,
    timeZone
  );

export const messageTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? `Today ${clock(at, timeZone)}`
    : formatIn(at, MAIL_STAMP.day, timeZone);

export const personTime = (at: Date, now: Date, timeZone?: string) =>
  weekStamp(at, now, timeZone, MAIL_STAMP);

export const rowTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone) ? clock(at, timeZone) : clock12(at, timeZone);

export const collapsedTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? clock12(at, timeZone)
    : longDate(at, now, timeZone);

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

export const typicalReply = (hours: number | null) => {
  if (hours === null) {
    return null;
  }
  if (hours < 1) {
    return "usually replies within an hour";
  }
  if (hours < 20) {
    return `usually replies within ${plural(Math.round(hours), "hour")}`;
  }
  const days = Math.max(1, Math.round(hours / 24));
  return days === 1
    ? "usually replies within a day"
    : `usually replies within ${days} days`;
};
