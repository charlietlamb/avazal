import { type LocalDate, localDateKey } from "@avazal/schema/time/zoned-time";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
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

const STEP_BUTTON = "rounded-sm outline-hidden hover:text-ink-muted";

const MONTH_STEPS = [
  { label: "Previous month", offset: -1, Icon: CaretLeftIcon },
  { label: "Next month", offset: 1, Icon: CaretRightIcon },
] as const;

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
        {MONTH_STEPS.map(({ label, offset, Icon }) => (
          <IconButton
            aria-label={label}
            className={STEP_BUTTON}
            key={offset}
            onClick={() => step(offset)}
            size="xs"
            variant="faint"
          >
            <Icon />
          </IconButton>
        ))}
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
