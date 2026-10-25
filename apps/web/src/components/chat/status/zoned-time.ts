const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

interface WallClock {
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly month: number;
  readonly second: number;
  readonly weekday: number;
  readonly year: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timeZone: string) => {
  const cached =
    formatters.get(timeZone) ??
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
    });
  formatters.set(timeZone, cached);
  return cached;
};

export const wallClock = (at: Date, timeZone: string): WallClock => {
  const parts = new Map(
    formatterFor(timeZone)
      .formatToParts(at)
      .map((part) => [part.type, part.value] as const)
  );
  const number = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.get(type) ?? "0");
  return {
    year: number("year"),
    month: number("month"),
    day: number("day"),
    hour: number("hour"),
    minute: number("minute"),
    second: number("second"),
    weekday: WEEKDAYS.indexOf(parts.get("weekday") ?? "Sun"),
  };
};

export const zoneOffsetMinutes = (at: Date, timeZone: string) => {
  const clock = wallClock(at, timeZone);
  const asUtc = Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day,
    clock.hour,
    clock.minute,
    clock.second
  );
  return Math.round(
    (asUtc - Math.floor(at.getTime() / 1000) * 1000) / MINUTE_MS
  );
};

export const atWallTime = (
  base: Date,
  timeZone: string,
  {
    addDays = 0,
    hour,
    minute = 0,
  }: {
    readonly addDays?: number;
    readonly hour: number;
    readonly minute?: number;
  }
) => {
  const clock = wallClock(base, timeZone);
  const guess = Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day + addDays,
    hour,
    minute
  );
  const first =
    guess - zoneOffsetMinutes(new Date(guess), timeZone) * MINUTE_MS;
  return new Date(
    guess - zoneOffsetMinutes(new Date(first), timeZone) * MINUTE_MS
  );
};

export const daysBetween = (from: Date, to: Date, timeZone: string) => {
  const day = (at: Date) => {
    const clock = wallClock(at, timeZone);
    return Date.UTC(clock.year, clock.month - 1, clock.day) / DAY_MS;
  };
  return day(to) - day(from);
};

export const localTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;
