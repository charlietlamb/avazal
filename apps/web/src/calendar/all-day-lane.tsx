import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { allDayOn } from "@/calendar/calendar-layout";

const ALL_DAY_ROW = 22;

export function AllDayLane({
  day,
  events,
  rows,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly rows: number;
}) {
  return (
    <div
      className="flex flex-col gap-1 border-border border-b px-1 py-1"
      style={{ minHeight: rows * ALL_DAY_ROW + 8 }}
    >
      {events
        .filter((event) => allDayOn(event, day))
        .map((event) => (
          <span
            className="truncate rounded-sm border border-hairline bg-selected px-1.5 font-medium text-[11px] text-ink-body leading-[18px]"
            data-all-day={event.title}
            key={event.id}
          >
            {event.title}
          </span>
        ))}
    </div>
  );
}
