import type { Weekday } from "@avazal/schema/calendar/scheduling";

export const WEEK: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const WORK_WEEK = WEEK.slice(0, 5);

const WEEKEND = WEEK.slice(5);

const DAY_NAME: Readonly<Record<Weekday, string>> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

export const dayInitials = (day: Weekday) => DAY_NAME[day].slice(0, 2);

export const dayName = (day: Weekday) => DAY_NAME[day];

const inWeekOrder = (days: readonly Weekday[]) =>
  WEEK.filter((day) => days.includes(day));

const sameDays = (days: readonly Weekday[], set: readonly Weekday[]) =>
  days.length === set.length && set.every((day) => days.includes(day));

export const daysLabel = (days: readonly Weekday[]) => {
  if (sameDays(days, WEEK)) {
    return "Every day";
  }
  if (sameDays(days, WORK_WEEK)) {
    return "Weekdays";
  }
  if (sameDays(days, WEEKEND)) {
    return "Weekends";
  }
  const [only] = days;
  if (days.length === 1 && only !== undefined) {
    return `${DAY_NAME[only]}s`;
  }
  return inWeekOrder(days)
    .map((day) => DAY_NAME[day].slice(0, 3))
    .join(", ");
};

export const toggleDay = (days: readonly Weekday[], day: Weekday) =>
  days.includes(day)
    ? inWeekOrder(days.filter((picked) => picked !== day))
    : inWeekOrder([...days, day]);

const HALF_HOURS: readonly string[] = Array.from(
  { length: 48 },
  (_, index) =>
    `${String(Math.floor(index / 2)).padStart(2, "0")}:${index % 2 === 0 ? "00" : "30"}`
);

export const clockTimes = (current: string): readonly string[] =>
  HALF_HOURS.includes(current)
    ? HALF_HOURS
    : [...HALF_HOURS, current].toSorted();

const LEADING_ZERO = /^0(?=\d:)/;

export const clockLabel = (time: string) => time.replace(LEADING_ZERO, "");

export interface ScheduleValues {
  readonly at: string;
  readonly days: readonly Weekday[];
  readonly reads: readonly string[];
}
