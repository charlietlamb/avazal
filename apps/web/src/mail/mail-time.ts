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

export const dayRange = (from: Date, to: Date, timeZone?: string) => {
  const start = shortDay(from, timeZone);
  const end = shortDay(to, timeZone);
  if (start === end) {
    return start;
  }
  const sameMonth =
    format(from, { month: "short" }, timeZone) ===
    format(to, { month: "short" }, timeZone);
  return sameMonth
    ? `${start} – ${format(to, { day: "numeric" }, timeZone)}`
    : `${start} – ${end}`;
};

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
