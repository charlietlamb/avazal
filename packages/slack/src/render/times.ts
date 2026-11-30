import { DateTime, Duration } from "effect";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const DAY = Duration.toMillis(Duration.days(1));
const HOUR = Duration.toMillis(Duration.hours(1));
const MINUTE = Duration.toMillis(Duration.minutes(1));

const dayOf = (at: DateTime.Utc) =>
  Math.floor(DateTime.toEpochMillis(at) / DAY);

export const unixOf = (at: DateTime.Utc) =>
  Math.floor(DateTime.toEpochMillis(at) / 1000);

export const ageOf = (at: DateTime.Utc, now: DateTime.Utc) => {
  const elapsed = Math.max(
    0,
    DateTime.toEpochMillis(now) - DateTime.toEpochMillis(at)
  );
  const days = dayOf(now) - dayOf(at);
  if (elapsed < HOUR) {
    return `${Math.max(1, Math.floor(elapsed / MINUTE))}m`;
  }
  if (days <= 0) {
    return `${Math.floor(elapsed / HOUR)}h`;
  }
  return days === 1 ? "Yesterday" : `${days}d`;
};

export const clockOf = (at: DateTime.Utc) => {
  const { hours, minutes } = DateTime.toParts(at);
  const meridiem = hours < 12 ? "AM" : "PM";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${meridiem}`;
};

const monthDay = (month: number, day: number) =>
  `${MONTHS[month - 1] ?? ""} ${day}`;

export const shortDateOf = (at: DateTime.Utc) => {
  const { month, day } = DateTime.toParts(at);
  return monthDay(month, day);
};

export const isoDayLabel = (isoDay: string) => {
  const [, month = "1", day = "1"] = isoDay.split("-");
  return monthDay(Number(month), Number(day));
};
