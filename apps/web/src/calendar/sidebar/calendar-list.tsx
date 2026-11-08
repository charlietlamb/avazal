import { cn } from "@avazal/ui/lib/utils";
import { useCalendarSelection } from "@/calendar/events/use-calendar-selection";

export function CalendarList() {
  const { calendars, toggle } = useCalendarSelection();
  const list = calendars ?? [];
  return (
    <ul
      aria-label="Calendars"
      className="flex min-w-0 gap-1.5 overflow-hidden max-xl:hidden"
    >
      {list.map((calendar) => (
        <li className="min-w-0" key={calendar.id}>
          <button
            aria-pressed={calendar.selected}
            className={cn(
              "flex h-6 max-w-56 items-center gap-1.5 whitespace-nowrap rounded-sm border border-border px-2 text-xs leading-4",
              calendar.selected
                ? "bg-selected text-ink"
                : "text-ink-faint line-through"
            )}
            onClick={() => toggle(calendar.id)}
            type="button"
          >
            <span
              className="size-1.5 shrink-0 rounded-full bg-ink-faint"
              style={
                calendar.color === null
                  ? undefined
                  : { backgroundColor: calendar.color }
              }
            />
            <span className="truncate">{calendar.summary}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
