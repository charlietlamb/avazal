import type { LocalDate } from "@avazal/schema/zoned-time";
import {
  type CalendarView,
  isSameDay,
  monthGrid,
  stepDate,
} from "@/calendar/calendar-range";

const WEEK_LENGTH = 7;

export type MiniDayTone = "outside" | "inside" | "current" | "today";

export const monthOf = (date: LocalDate): LocalDate => ({ ...date, day: 1 });

export const shiftMonth = (month: LocalDate, direction: 1 | -1) =>
  stepDate("month", month, direction);

export const miniMonthWeeks = (
  month: LocalDate
): readonly (readonly LocalDate[])[] => {
  const cells = monthGrid(month);
  return Array.from({ length: cells.length / WEEK_LENGTH }, (_, week) =>
    cells.slice(week * WEEK_LENGTH, (week + 1) * WEEK_LENGTH)
  );
};

export const isCurrentWeek = (
  week: readonly LocalDate[],
  view: CalendarView,
  date: LocalDate
) => view === "week" && week.some((day) => isSameDay(day, date));

export const miniDayTone = ({
  current,
  day,
  month,
  today,
}: {
  readonly current: boolean;
  readonly day: LocalDate;
  readonly month: LocalDate;
  readonly today: LocalDate;
}): MiniDayTone => {
  if (isSameDay(day, today)) {
    return "today";
  }
  if (current) {
    return "current";
  }
  return day.month === month.month && day.year === month.year
    ? "inside"
    : "outside";
};
