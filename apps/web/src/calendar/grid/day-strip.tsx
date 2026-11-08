import { type LocalDate, localDateKey } from "@avazal/schema/time/zoned-time";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { cn } from "@avazal/ui/lib/utils";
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
              "flex h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-sm tabular-nums outline-none hover:bg-selected/60",
              FOCUS_RING,
              selected && "bg-selected hover:bg-selected"
            )}
            key={localDateKey(candidate)}
            onClick={() => onDay(candidate)}
            type="button"
          >
            <span
              className={cn(
                "text-2xs leading-3.5",
                selected ? "text-ink-secondary" : "text-ink-faint"
              )}
            >
              {formatLocalDay(candidate, "EEE")}
            </span>
            <span
              className={cn(
                "text-label leading-4",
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
