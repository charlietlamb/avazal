import type { CalendarEventView } from "@avazal/schema/calendar/api";
import {
  addDays,
  type LocalDate,
  localDateKey,
  weekday,
} from "@avazal/schema/time/zoned-time";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import {
  allDayOn,
  type CalendarWindow,
  dayWindow,
  weekDays,
} from "@/calendar/layout/calendar-layout";

export const CALENDAR_VIEWS = ["day", "week", "month"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export interface CalendarPlace {
  readonly date: LocalDate;
  readonly view: CalendarView;
}

const DAY_MS = 86_400_000;
const MONTH_CELLS = 42;
const WORKWEEK = 5;

const dayNumber = (date: LocalDate) =>
  Date.UTC(date.year, date.month - 1, date.day) / DAY_MS;

const daysApart = (from: LocalDate, to: LocalDate) =>
  dayNumber(to) - dayNumber(from);

export const isSameDay = (left: LocalDate, right: LocalDate) =>
  localDateKey(left) === localDateKey(right);

export const isCalendarView = (value: unknown): value is CalendarView =>
  CALENDAR_VIEWS.some((view) => view === value);

export const firstOfMonth = (date: LocalDate): LocalDate => ({
  ...date,
  day: 1,
});

const addMonths = (date: LocalDate, months: number): LocalDate => {
  const index = date.year * 12 + date.month - 1 + months;
  return { year: Math.floor(index / 12), month: (index % 12) + 1, day: 1 };
};

export const monthGrid = (date: LocalDate): readonly LocalDate[] => {
  const [start = date] = weekDays(firstOfMonth(date));
  return Array.from({ length: MONTH_CELLS }, (_, offset) =>
    addDays(start, offset)
  );
};

export const rangeDays = (
  view: CalendarView,
  date: LocalDate
): readonly LocalDate[] => {
  if (view === "day") {
    return [date];
  }
  return view === "week" ? weekDays(date) : monthGrid(date);
};

export const stepDate = (
  view: CalendarView,
  date: LocalDate,
  direction: 1 | -1
): LocalDate => {
  if (view === "day") {
    return addDays(date, direction);
  }
  return view === "week"
    ? addDays(date, 7 * direction)
    : addMonths(date, direction);
};

const thursdayOf = (date: LocalDate) =>
  addDays(date, 3 - ((weekday(date) + 6) % 7));

export const isoWeek = (date: LocalDate) => {
  const thursday = thursdayOf(date);
  const firstThursday = thursdayOf({ year: thursday.year, month: 1, day: 4 });
  return 1 + Math.round(daysApart(firstThursday, thursday) / 7);
};

export const calendarTitle = (view: CalendarView, date: LocalDate) => {
  if (view === "day") {
    return formatLocalDay(date, "EEEE d MMMM");
  }
  const month = formatLocalDay(date, "MMMM yyyy");
  return view === "week" ? `${month} – Week ${isoWeek(date)}` : month;
};

export const relativeDay = (day: LocalDate, today: LocalDate) => {
  const apart = daysApart(today, day);
  if (apart === 0) {
    return "Today";
  }
  if (apart === 1) {
    return "Tomorrow";
  }
  if (apart === -1) {
    return "Yesterday";
  }
  const weeks = Math.floor(
    daysApart(weekDays(today)[0] ?? today, weekDays(day)[0] ?? day) / 7
  );
  if (weeks === 0) {
    return "This week";
  }
  if (weeks === 1) {
    return "Next week";
  }
  return weeks === -1 ? "Last week" : null;
};

export const daysWindow = (
  days: readonly LocalDate[],
  timeZone: string
): CalendarWindow => {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) {
    throw new Error("A calendar range needs at least one day");
  }
  return {
    from: dayWindow(first, timeZone).from,
    to: dayWindow(last, timeZone).to,
    timeZone,
  };
};

const startsAt = (event: CalendarEventView) =>
  event.time._tag === "Timed" ? event.time.start.getTime() : 0;

export const eventsOn = (
  events: readonly CalendarEventView[],
  day: LocalDate,
  timeZone: string
): readonly CalendarEventView[] => {
  const window = dayWindow(day, timeZone);
  return events
    .filter((event) =>
      event.time._tag === "AllDay"
        ? allDayOn(event, day)
        : event.time.start < window.to && event.time.end > window.from
    )
    .toSorted((left, right) => startsAt(left) - startsAt(right));
};

export const stripDays = (day: LocalDate): readonly LocalDate[] => {
  const week = weekDays(day);
  const isWeekend = weekday(day) === 0 || weekday(day) === 6;
  return isWeekend ? week : week.slice(0, WORKWEEK);
};
