import { type LocalDate, localDateKey } from "@avazal/schema/time/zoned-time";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { CalendarPlace } from "@/calendar/calendar-range";
import { MiniMonthDay } from "@/calendar/mini-month/mini-month-day";
import {
  isCurrentWeek,
  miniDayTone,
  miniMonthWeeks,
} from "@/calendar/mini-month/mini-month-grid";
import { useMiniMonth } from "@/calendar/mini-month/use-mini-month";

const STEP_BUTTON = `flex size-5 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-hidden hover:bg-alpha-4 hover:text-ink-muted ${FOCUS_RING} [&_svg]:size-3`;

export function MiniMonth({
  date,
  onPlace,
  today,
  view,
}: CalendarPlace & {
  readonly onPlace: (place: CalendarPlace) => void;
  readonly today: LocalDate;
}) {
  const { month, step } = useMiniMonth(date);
  const weeks = miniMonthWeeks(month);
  const pick = (day: LocalDate) => onPlace({ view, date: day });
  return (
    <section
      aria-label="Mini calendar"
      className="flex flex-col gap-0.5 px-4 pt-1 pb-3.5"
      data-design="mini-month"
    >
      <div className="flex h-7 shrink-0 items-center pl-1.5">
        <h2 className="flex-1 font-medium text-ink-body text-xs">
          {formatLocalDay(month, "MMMM yyyy")}
        </h2>
        <button
          aria-label="Previous month"
          className={STEP_BUTTON}
          onClick={() => step(-1)}
          type="button"
        >
          <CaretLeftIcon />
        </button>
        <button
          aria-label="Next month"
          className={STEP_BUTTON}
          onClick={() => step(1)}
          type="button"
        >
          <CaretRightIcon />
        </button>
      </div>
      <div aria-hidden className="flex h-5 shrink-0 items-center">
        {(weeks[0] ?? []).map((day) => (
          <span
            className="w-7.5 shrink-0 text-center text-2xs text-ink-subtle leading-3.5"
            key={localDateKey(day)}
          >
            {formatLocalDay(day, "EEEEE")}
          </span>
        ))}
      </div>
      <div className="flex flex-col">
        {weeks.map((week) => {
          const current = isCurrentWeek(week, view, date);
          return (
            <div
              className={cn(
                "flex h-6.5 shrink-0 items-center rounded-md",
                current && "bg-alpha-4"
              )}
              key={localDateKey(week[0] ?? month)}
            >
              {week.map((day) => (
                <MiniMonthDay
                  day={day}
                  key={localDateKey(day)}
                  onPick={pick}
                  tone={miniDayTone({ current, day, month, today })}
                />
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
