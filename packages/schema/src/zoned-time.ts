import { TZDate, tzOffset } from "@date-fns/tz";

export interface LocalDate {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

export interface LocalDateTime extends LocalDate {
  readonly hour: number;
  readonly minute: number;
}

export const localDateTime = (at: Date, timeZone: string): LocalDateTime => {
  const wall = new TZDate(at, timeZone);
  return {
    year: wall.getFullYear(),
    month: wall.getMonth() + 1,
    day: wall.getDate(),
    hour: wall.getHours(),
    minute: wall.getMinutes(),
  };
};

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

const offsetMillis = (at: number, timeZone: string) =>
  tzOffset(timeZone, new Date(at)) * MINUTE_MS;

export const zonedInstant = (local: LocalDateTime, timeZone: string) => {
  const wall = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute
  );
  const before = wall - offsetMillis(wall - DAY_MS, timeZone);
  const after = wall - offsetMillis(wall + DAY_MS, timeZone);
  const existing = [before, after].filter(
    (candidate) => candidate + offsetMillis(candidate, timeZone) === wall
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

const TIME_ZONE_CHECK_MS = 60_000;
let knownTimeZone = { at: Number.NEGATIVE_INFINITY, timeZone: "UTC" };

export const browserTimeZone = () => {
  const now = Date.now();
  if (now - knownTimeZone.at >= TIME_ZONE_CHECK_MS) {
    knownTimeZone = {
      at: now,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }
  return knownTimeZone.timeZone;
};

const pad = (value: number) => String(value).padStart(2, "0");

export const localDateKey = ({ year, month, day }: LocalDate) =>
  `${year}-${pad(month)}-${pad(day)}`;

export const parseLocalDate = (key: string): LocalDate => {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return { year, month, day };
};
