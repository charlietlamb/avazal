import { cn } from "@avazal/ui/lib/utils";
import { CALENDAR_VIEWS, type CalendarView } from "@/calendar/calendar-range";

const VIEW_LABEL: Record<CalendarView, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};

export function CalendarViewSwitch({
  onView,
  view,
}: {
  readonly onView: (view: CalendarView) => void;
  readonly view: CalendarView;
}) {
  return (
    <fieldset
      aria-label="Calendar view"
      className="flex h-7 items-center gap-0.5 rounded-control bg-alpha-4 p-0.5"
    >
      {CALENDAR_VIEWS.map((candidate) => (
        <button
          aria-pressed={candidate === view}
          className={cn(
            "h-6 rounded-item px-2.5 font-medium text-label leading-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
            candidate === view
              ? "bg-panel text-ink shadow-xs"
              : "text-ink-muted hover:text-ink"
          )}
          key={candidate}
          onClick={() => onView(candidate)}
          type="button"
        >
          {VIEW_LABEL[candidate]}
        </button>
      ))}
    </fieldset>
  );
}
