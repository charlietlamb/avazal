import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { type LocalDate, localDateKey } from "@avazal/schema/time/zoned-time";
import { AllDayLane } from "@/calendar/grid/all-day-lane";
import { DayHeading } from "@/calendar/grid/day-heading";
import { HourGutter } from "@/calendar/grid/hour-gutter";
import { TimedColumn } from "@/calendar/grid/timed-column";
import { useOpeningScroll } from "@/calendar/grid/use-opening-scroll";
import { allDayRows } from "@/calendar/layout/calendar-layout";

const columnKey = (count: number, day: LocalDate) =>
  `${count}:${localDateKey(day)}`;

export function WeekView({
  days,
  events,
  now,
  timeZone,
  today,
  workStart,
}: {
  readonly days: readonly LocalDate[];
  readonly events: readonly CalendarEventView[];
  readonly now: Date;
  readonly timeZone: string;
  readonly today: LocalDate;
  readonly workStart?: number;
}) {
  const openingScroll = useOpeningScroll({
    days,
    events,
    now,
    timeZone,
    workStart,
  });
  const rows = allDayRows(events, days);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-week-view>
      {/* Same thin gutter the body scroller gets globally, so columns line up. */}
      <div className="flex overflow-hidden border-border border-b pr-2 [scrollbar-gutter:stable] [scrollbar-width:thin]">
        <div className="w-11 shrink-0" />
        {days.map((day) => (
          <div
            className="flex min-w-0 flex-1 flex-col border-border border-l"
            key={columnKey(days.length, day)}
          >
            <DayHeading day={day} today={today} />
            <AllDayLane day={day} events={events} rows={rows} />
          </div>
        ))}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto pr-2 [scrollbar-gutter:stable]"
        ref={openingScroll}
      >
        <div className="flex">
          <HourGutter />
          {days.map((day) => (
            <TimedColumn
              day={day}
              events={events}
              key={columnKey(days.length, day)}
              now={now}
              timeZone={timeZone}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
