import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { LocalDate } from "@avazal/schema/time/zoned-time";
import type { OfferBlock } from "@/calendar/events/offer-blocks";
import { AllDayLane } from "@/calendar/grid/all-day-lane";
import { HourGutter } from "@/calendar/grid/hour-gutter";
import { TimedColumn } from "@/calendar/grid/timed-column";
import { useOpeningScroll } from "@/calendar/grid/use-opening-scroll";
import { allDayRows } from "@/calendar/layout/calendar-layout";

export function DayColumn({
  day,
  events,
  offers,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly offers?: readonly OfferBlock[];
  readonly timeZone: string;
}) {
  const openingScroll = useOpeningScroll({ days: [day], events, timeZone });
  return (
    <>
      <AllDayLane day={day} events={events} rows={allDayRows(events, [day])} />
      <div className="min-h-0 flex-1 overflow-y-auto" ref={openingScroll}>
        <div className="flex">
          <HourGutter />
          <TimedColumn
            day={day}
            events={events}
            offers={offers}
            timeZone={timeZone}
          />
        </div>
      </div>
    </>
  );
}
