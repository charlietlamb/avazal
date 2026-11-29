import type { Weekday } from "@avazal/schema/calendar/scheduling";
import {
  dayInitials,
  dayName,
  toggleDay,
  WEEK,
} from "@/triggers/schedule-days";

export function ScheduleDays({
  days,
  onChange,
}: {
  readonly days: readonly Weekday[];
  readonly onChange: (days: readonly Weekday[]) => void;
}) {
  return (
    <fieldset aria-label="Days" className="flex items-center gap-0.75">
      {WEEK.map((day) => (
        <button
          aria-label={dayName(day)}
          aria-pressed={days.includes(day)}
          className="flex h-6 w-7.5 shrink-0 items-center justify-center rounded-md border border-hairline font-medium text-ink-subtle text-xs leading-4 outline-none hover:bg-alpha-4 focus-visible:inset-ring-ink-muted aria-pressed:border-line-strong aria-pressed:bg-selected aria-pressed:font-semibold aria-pressed:text-ink"
          key={day}
          onClick={() => onChange(toggleDay(days, day))}
          type="button"
        >
          {dayInitials(day)}
        </button>
      ))}
    </fieldset>
  );
}
