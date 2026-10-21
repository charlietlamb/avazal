import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { AllDayLane } from "@/calendar/all-day-lane";
import { allDayOn } from "@/calendar/calendar-layout";
import { HourGutter } from "@/calendar/hour-gutter";
import { TimedColumn } from "@/calendar/timed-column";

export function DayColumn({
  day,
  events,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly timeZone: string;
}) {
  const rows = events.filter((event) => allDayOn(event, day)).length;
  return (
    <div className="flex min-w-0 flex-col">
      <AllDayLane day={day} events={events} rows={Math.max(rows, 1)} />
      <div className="flex">
        <HourGutter />
        <TimedColumn day={day} events={events} timeZone={timeZone} />
      </div>
    </div>
  );
}
