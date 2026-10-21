export interface LocalDate {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

export interface LocalDateTime extends LocalDate {
  readonly hour: number;
  readonly minute: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

const wallFormatter = (timeZone: string) => {
  const cached = formatters.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  formatters.set(timeZone, formatter);
  return formatter;
};

const part = (parts: Intl.DateTimeFormatPart[], type: string) =>
  Number(parts.find((candidate) => candidate.type === type)?.value ?? 0);

const wallMillis = (at: number, timeZone: string) => {
  const parts = wallFormatter(timeZone).formatToParts(at);
  return Date.UTC(
    part(parts, "year"),
    part(parts, "month") - 1,
    part(parts, "day"),
    part(parts, "hour"),
    part(parts, "minute"),
    part(parts, "second")
  );
};

const DAY_MS = 86_400_000;

const offsetAt = (at: number, timeZone: string) => {
  const whole = at - (at % 1000);
  return wallMillis(whole, timeZone) - whole;
};

export const localDateTime = (at: Date, timeZone: string): LocalDateTime => {
  const wall = new Date(wallMillis(at.getTime(), timeZone));
  return {
    year: wall.getUTCFullYear(),
    month: wall.getUTCMonth() + 1,
    day: wall.getUTCDate(),
    hour: wall.getUTCHours(),
    minute: wall.getUTCMinutes(),
  };
};

export const zonedInstant = (local: LocalDateTime, timeZone: string) => {
  const wall = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute
  );
  const before = wall - offsetAt(wall - DAY_MS, timeZone);
  const after = wall - offsetAt(wall + DAY_MS, timeZone);
  const existing = [before, after].filter(
    (candidate) => wallMillis(candidate, timeZone) === wall
  );
  return new Date(existing.length === 0 ? before : Math.min(...existing));
};

const civil = (date: LocalDate) =>
  new Date(Date.UTC(date.year, date.month - 1, date.day));

export const addDays = (date: LocalDate, days: number): LocalDate => {
  const moved = civil(date);
  moved.setUTCDate(moved.getUTCDate() + days);
  return {
    year: moved.getUTCFullYear(),
    month: moved.getUTCMonth() + 1,
    day: moved.getUTCDate(),
  };
};

export const weekday = (date: LocalDate) => civil(date).getUTCDay();

export const browserTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

const pad = (value: number) => String(value).padStart(2, "0");

export const localDateKey = ({ year, month, day }: LocalDate) =>
  `${year}-${pad(month)}-${pad(day)}`;

export const parseLocalDate = (key: string): LocalDate => {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return { year, month, day };
};
