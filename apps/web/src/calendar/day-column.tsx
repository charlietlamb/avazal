import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { AllDayLane } from "@/calendar/all-day-lane";
import { allDayRows } from "@/calendar/calendar-layout";
import { HourGutter } from "@/calendar/hour-gutter";
import type { OfferBlock } from "@/calendar/offer-blocks";
import { TimedColumn } from "@/calendar/timed-column";
import { useOpeningScroll } from "@/calendar/use-opening-scroll";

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
