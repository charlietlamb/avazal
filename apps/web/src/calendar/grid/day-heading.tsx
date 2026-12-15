import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { cn } from "@avazal/ui/lib/utils";
import { isSameDay } from "@/calendar/calendar-range";
import { CalendarDateNumber } from "@/calendar/grid/calendar-date-number";

export function DayHeading({
  day,
  today,
}: {
  readonly day: LocalDate;
  readonly today: LocalDate;
}) {
  const isToday = isSameDay(day, today);
  return (
    <p
      aria-current={isToday ? "date" : undefined}
      className={cn(
        "flex h-8 items-center justify-center gap-1.5 px-2 font-medium text-xs tabular-nums leading-4",
        isToday ? "text-ink" : "text-ink-secondary"
      )}
    >
      {formatLocalDay(day, "EEE")}
      <CalendarDateNumber today={isToday}>{day.day}</CalendarDateNumber>
    </p>
  );
}
