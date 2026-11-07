import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { EventBlock } from "@/calendar/events/event-block";
import { allDayOn } from "@/calendar/layout/calendar-layout";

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
      className="flex flex-col gap-1 px-1 py-1"
      style={{ minHeight: rows * ALL_DAY_ROW + 8 }}
    >
      {events
        .filter((event) => allDayOn(event, day))
        .map((event) => (
          <EventBlock
            className="truncate rounded-sm border border-hairline bg-selected px-1.5 font-medium text-2xs text-ink-body leading-4.5"
            data-all-day={event.title}
            eventId={event.id}
            key={event.id}
          >
            {event.title}
          </EventBlock>
        ))}
    </div>
  );
}
