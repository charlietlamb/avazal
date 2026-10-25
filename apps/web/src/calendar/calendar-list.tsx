import { cn } from "@avazal/ui/lib/utils";
import { useCalendarSelection } from "@/calendar/use-calendar-selection";

export function CalendarList() {
  const { calendars, toggle } = useCalendarSelection();
  const list = calendars ?? [];
  return (
    <ul aria-label="Calendars" className="flex flex-wrap gap-1.5">
      {list.map((calendar) => (
        <li key={calendar.id}>
          <button
            aria-pressed={calendar.selected}
            className={cn(
              "flex h-6 items-center gap-1.5 rounded-sm border border-border px-2 text-xs leading-4",
              calendar.selected
                ? "bg-selected text-ink"
                : "text-ink-faint line-through"
            )}
            onClick={() => toggle(calendar.id)}
            type="button"
          >
            <span
              className="size-1.5 rounded-full bg-ink-faint"
              style={
                calendar.color === null
                  ? undefined
                  : { backgroundColor: calendar.color }
              }
            />
            {calendar.summary}
          </button>
        </li>
      ))}
    </ul>
  );
}
