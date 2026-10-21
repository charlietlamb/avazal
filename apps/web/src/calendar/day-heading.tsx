import type { LocalDate } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { formatDay } from "@/calendar/calendar-layout";
import { isSameDay } from "@/calendar/calendar-range";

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
        "flex h-8 items-center justify-center gap-1.5 px-2 font-medium text-[12px] tabular-nums leading-4",
        isToday ? "text-ink" : "text-ink-secondary"
      )}
    >
      {formatDay(day, { weekday: "short" })}
      <span
        className={cn(
          "flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1",
          isToday && "bg-brand text-primary-foreground"
        )}
      >
        {day.day}
      </span>
    </p>
  );
}
