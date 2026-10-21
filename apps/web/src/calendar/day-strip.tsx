import { type LocalDate, localDateKey } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { formatDay } from "@/calendar/calendar-layout";
import { isSameDay, stripDays } from "@/calendar/calendar-range";

export function DayStrip({
  day,
  onDay,
  today,
}: {
  readonly day: LocalDate;
  readonly onDay: (day: LocalDate) => void;
  readonly today: LocalDate;
}) {
  return (
    <div className="flex gap-1 border-border border-b px-3 pb-2.5">
      {stripDays(day).map((candidate) => {
        const selected = isSameDay(candidate, day);
        return (
          <button
            aria-pressed={selected}
            className={cn(
              "flex h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-sm tabular-nums outline-none hover:bg-selected/60 focus-visible:ring-2 focus-visible:ring-ring/30",
              selected && "bg-selected hover:bg-selected"
            )}
            key={localDateKey(candidate)}
            onClick={() => onDay(candidate)}
            type="button"
          >
            <span
              className={cn(
                "text-[11px] leading-[14px]",
                selected ? "text-ink-secondary" : "text-ink-faint"
              )}
            >
              {formatDay(candidate, { weekday: "short" })}
            </span>
            <span
              className={cn(
                "text-[13px] leading-4",
                selected
                  ? "font-semibold text-ink"
                  : "font-medium text-ink-body",
                isSameDay(candidate, today) && !selected && "text-brand-text"
              )}
            >
              {candidate.day}
            </span>
          </button>
        );
      })}
    </div>
  );
}
