import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { AllDayLane } from "@/calendar/all-day-lane";
import { allDayOn, HOUR_HEIGHT } from "@/calendar/calendar-layout";
import { HourGutter } from "@/calendar/hour-gutter";
import { TimedColumn } from "@/calendar/timed-column";

const FIRST_HOUR = 7;

const columnTitle = (day: LocalDate) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(day.year, day.month - 1, day.day)));

const scrollToMorning = (element: HTMLDivElement | null) => {
  if (element !== null) {
    element.scrollTop = FIRST_HOUR * HOUR_HEIGHT;
  }
};

export function WeekView({
  days,
  events,
  timeZone,
}: {
  readonly days: readonly LocalDate[];
  readonly events: readonly CalendarEventView[];
  readonly timeZone: string;
}) {
  const rows = Math.max(
    1,
    ...days.map((day) => events.filter((event) => allDayOn(event, day)).length)
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-week-view>
      <div className="flex border-border border-b pr-2">
        <div className="w-11 shrink-0" />
        {days.map((day) => (
          <div
            className="flex min-w-0 flex-1 flex-col border-border border-l"
            key={`${day.month}-${day.day}`}
          >
            <p className="px-2 py-1.5 font-medium text-[12px] text-ink-secondary leading-4">
              {columnTitle(day)}
            </p>
            <AllDayLane day={day} events={events} rows={rows} />
          </div>
        ))}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto pr-2"
        ref={scrollToMorning}
      >
        <div className="flex">
          <HourGutter />
          {days.map((day) => (
            <TimedColumn
              day={day}
              events={events}
              key={`${day.month}-${day.day}`}
              timeZone={timeZone}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
