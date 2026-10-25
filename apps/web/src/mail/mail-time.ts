import {
  clock12,
  dayOffset,
  formatIn,
  nearDay,
  sameDayIn,
  sameMonthIn,
  sameYearIn,
} from "@avazal/ui/lib/format-date";

const DAY_MS = 86_400_000;

const clock = (at: Date, timeZone: string | undefined) =>
  formatIn(at, "h:mm", timeZone);

const shortDay = (at: Date, timeZone: string | undefined) =>
  formatIn(at, "MMM d", timeZone);

export const listTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone) ? clock(at, timeZone) : shortDay(at, timeZone);

export const messageTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? `Today ${clock(at, timeZone)}`
    : shortDay(at, timeZone);

export const daysBetween = (from: Date, to: Date) =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));

export const pluralDays = (days: number) =>
  days === 1 ? "1 day" : `${days} days`;

export const typicalReply = (hours: number | null) => {
  if (hours === null) {
    return null;
  }
  if (hours < 1) {
    return "usually replies within an hour";
  }
  if (hours < 20) {
    const rounded = Math.round(hours);
    return `usually replies within ${rounded} hour${rounded === 1 ? "" : "s"}`;
  }
  const days = Math.max(1, Math.round(hours / 24));
  return days === 1
    ? "usually replies within a day"
    : `usually replies within ${days} days`;
};

const longDate = (at: Date, now: Date, timeZone: string | undefined) =>
  formatIn(
    at,
    sameYearIn(at, now, timeZone) ? "EEEE do MMMM" : "EEEE do MMMM yyyy",
    timeZone
  );

const isYesterday = (at: Date, now: Date, timeZone: string | undefined) =>
  dayOffset(at, now, timeZone) === -1;

export const rowTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone) ? clock(at, timeZone) : clock12(at, timeZone);

export const dayLabel = (at: Date, now: Date, timeZone?: string) =>
  nearDay(at, now, timeZone) ?? longDate(at, now, timeZone);

export const dayLabelKey = (at: Date, timeZone?: string) =>
  formatIn(at, "M/d/yyyy", timeZone);

const WEEK_DAYS = 6;

export const personTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDayIn(at, now, timeZone)) {
    return clock(at, timeZone);
  }
  return now.getTime() - at.getTime() < WEEK_DAYS * DAY_MS
    ? formatIn(at, "EEE", timeZone)
    : shortDay(at, timeZone);
};

export const collapsedTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? clock12(at, timeZone)
    : longDate(at, now, timeZone);

export const expandedTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDayIn(at, now, timeZone)) {
    return clock12(at, timeZone);
  }
  const day = isYesterday(at, now, timeZone)
    ? "Yesterday"
    : longDate(at, now, timeZone);
  return `${day}, ${clock12(at, timeZone)}`;
};

export const clockTime = (at: Date, timeZone?: string) => clock12(at, timeZone);

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

export const timeUntil = (at: Date, now: Date, timeZone?: string) => {
  if (!sameDayIn(at, now, timeZone) || at <= now) {
    return null;
  }
  const minutes = Math.round((at.getTime() - now.getTime()) / MINUTE_MS);
  if (minutes < HOUR_MINUTES) {
    return `In ${minutes} min`;
  }
  const hours = Math.round(minutes / HOUR_MINUTES);
  return hours === 1 ? "In 1 hour" : `In ${hours} hours`;
};

export const foldRange = (from: Date, to: Date, timeZone?: string) => {
  const end = formatIn(to, "do MMMM", timeZone);
  if (sameDayIn(from, to, timeZone)) {
    return end;
  }
  const start = formatIn(
    from,
    sameMonthIn(from, to, timeZone) ? "do" : "do MMMM",
    timeZone
  );
  return `${start} – ${end}`;
};
