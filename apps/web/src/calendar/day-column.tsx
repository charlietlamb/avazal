import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { AllDayLane } from "@/calendar/all-day-lane";
import { allDayRows, scrollToHour } from "@/calendar/calendar-layout";
import { HourGutter } from "@/calendar/hour-gutter";
import { TimedColumn } from "@/calendar/timed-column";

const scrollToMorning = scrollToHour(8);

export function DayColumn({
  day,
  events,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly timeZone: string;
}) {
  return (
    <>
      <AllDayLane day={day} events={events} rows={allDayRows(events, [day])} />
      <div className="min-h-0 flex-1 overflow-y-auto" ref={scrollToMorning}>
        <div className="flex">
          <HourGutter />
          <TimedColumn day={day} events={events} timeZone={timeZone} />
        </div>
      </div>
    </>
  );
}
