const DAY_MS = 86_400_000;
const PERIOD_SUFFIX = /\s?[AP]M$/;

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatter = (
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined
) => {
  const key = `${timeZone ?? ""}|${JSON.stringify(options)}`;
  const cached = formatters.get(key);
  if (cached) {
    return cached;
  }
  const created = new Intl.DateTimeFormat("en-US", { ...options, timeZone });
  formatters.set(key, created);
  return created;
};

const format = (
  at: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined
) => formatter(options, timeZone).format(at);

const dayKey = (at: Date, timeZone: string | undefined) =>
  format(at, { year: "numeric", month: "numeric", day: "numeric" }, timeZone);

const isSameDay = (left: Date, right: Date, timeZone: string | undefined) =>
  dayKey(left, timeZone) === dayKey(right, timeZone);

const clockWithPeriod = (at: Date, timeZone: string | undefined) =>
  format(at, { hour: "numeric", minute: "2-digit", hour12: true }, timeZone);

const clock = (at: Date, timeZone: string | undefined) =>
  clockWithPeriod(at, timeZone).replace(PERIOD_SUFFIX, "");

const shortDay = (at: Date, timeZone: string | undefined) =>
  format(at, { month: "short", day: "numeric" }, timeZone);

export const listTime = (at: Date, now: Date, timeZone?: string) =>
  isSameDay(at, now, timeZone) ? clock(at, timeZone) : shortDay(at, timeZone);

export const messageTime = (at: Date, now: Date, timeZone?: string) =>
  isSameDay(at, now, timeZone)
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

const ORDINAL_SUFFIX: Record<Intl.LDMLPluralRule, string> = {
  zero: "th",
  one: "st",
  two: "nd",
  few: "rd",
  many: "th",
  other: "th",
};

const ordinals = new Intl.PluralRules("en-GB", { type: "ordinal" });

const ordinal = (day: number) =>
  `${day}${ORDINAL_SUFFIX[ordinals.select(day)]}`;

const dayOfMonth = (at: Date, timeZone: string | undefined) =>
  Number(format(at, { day: "numeric" }, timeZone));

const yearOf = (at: Date, timeZone: string | undefined) =>
  format(at, { year: "numeric" }, timeZone);

const longDate = (at: Date, now: Date, timeZone: string | undefined) => {
  const weekday = format(at, { weekday: "long" }, timeZone);
  const month = format(at, { month: "long" }, timeZone);
  const date = `${weekday} ${ordinal(dayOfMonth(at, timeZone))} ${month}`;
  return yearOf(at, timeZone) === yearOf(now, timeZone)
    ? date
    : `${date} ${yearOf(at, timeZone)}`;
};

const isYesterday = (at: Date, now: Date, timeZone: string | undefined) =>
  isSameDay(at, new Date(now.getTime() - DAY_MS), timeZone);

export const rowTime = (at: Date, now: Date, timeZone?: string) =>
  isSameDay(at, now, timeZone)
    ? clock(at, timeZone)
    : clockWithPeriod(at, timeZone);

export const dayLabel = (at: Date, now: Date, timeZone?: string) => {
  if (isSameDay(at, now, timeZone)) {
    return "Today";
  }
  if (isSameDay(at, new Date(now.getTime() + DAY_MS), timeZone)) {
    return "Tomorrow";
  }
  return isYesterday(at, now, timeZone)
    ? "Yesterday"
    : longDate(at, now, timeZone);
};

export const dayLabelKey = (at: Date, timeZone?: string) =>
  dayKey(at, timeZone);

const WEEK_DAYS = 6;

export const personTime = (at: Date, now: Date, timeZone?: string) => {
  if (isSameDay(at, now, timeZone)) {
    return clock(at, timeZone);
  }
  return now.getTime() - at.getTime() < WEEK_DAYS * DAY_MS
    ? format(at, { weekday: "short" }, timeZone)
    : shortDay(at, timeZone);
};

export const collapsedTime = (at: Date, now: Date, timeZone?: string) =>
  isSameDay(at, now, timeZone)
    ? clockWithPeriod(at, timeZone)
    : longDate(at, now, timeZone);

export const expandedTime = (at: Date, now: Date, timeZone?: string) => {
  if (isSameDay(at, now, timeZone)) {
    return clockWithPeriod(at, timeZone);
  }
  const day = isYesterday(at, now, timeZone)
    ? "Yesterday"
    : longDate(at, now, timeZone);
  return `${day}, ${clockWithPeriod(at, timeZone)}`;
};

export const clockTime = (at: Date, timeZone?: string) =>
  clockWithPeriod(at, timeZone);

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

export const timeUntil = (at: Date, now: Date, timeZone?: string) => {
  if (!isSameDay(at, now, timeZone) || at <= now) {
    return null;
  }
  const minutes = Math.round((at.getTime() - now.getTime()) / MINUTE_MS);
  if (minutes < HOUR_MINUTES) {
    return `In ${minutes} min`;
  }
  const hours = Math.round(minutes / HOUR_MINUTES);
  return hours === 1 ? "In 1 hour" : `In ${hours} hours`;
};

const dayAndMonth = (at: Date, timeZone: string | undefined) =>
  `${ordinal(dayOfMonth(at, timeZone))} ${format(at, { month: "long" }, timeZone)}`;

export const foldRange = (from: Date, to: Date, timeZone?: string) => {
  const end = dayAndMonth(to, timeZone);
  if (isSameDay(from, to, timeZone)) {
    return end;
  }
  const sameMonth =
    format(from, { year: "numeric", month: "numeric" }, timeZone) ===
    format(to, { year: "numeric", month: "numeric" }, timeZone);
  const start = sameMonth
    ? ordinal(dayOfMonth(from, timeZone))
    : dayAndMonth(from, timeZone);
  return `${start} – ${end}`;
};
