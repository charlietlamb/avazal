import { browserTimeZone, type LocalDate } from "@avazal/schema/zoned-time";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AllDayLane } from "@/calendar/all-day-lane";
import { allDayOn, dayWindow, HOUR_HEIGHT } from "@/calendar/calendar-layout";
import {
  calendarEventsQuery,
  calendarsQuery,
} from "@/calendar/calendar-queries";
import { HourGutter } from "@/calendar/hour-gutter";
import { TimedColumn } from "@/calendar/timed-column";

const FIRST_HOUR = 8;

const dayTitle = (day: LocalDate) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(day.year, day.month - 1, day.day)));

const scrollToMorning = (element: HTMLDivElement | null) => {
  if (element !== null) {
    element.scrollTop = FIRST_HOUR * HOUR_HEIGHT;
  }
};

export function ThreadDayPane({ day }: { readonly day: LocalDate }) {
  const timeZone = browserTimeZone();
  const calendars = useQuery(calendarsQuery());
  const events = useQuery(calendarEventsQuery(dayWindow(day, timeZone)));
  const shown = events.data ?? [];
  const connected = calendars.data === undefined || calendars.data.length > 0;
  return (
    <aside
      aria-label={`Calendar for ${dayTitle(day)}`}
      className="hidden w-[248px] shrink-0 flex-col border-border border-l xl:flex"
      data-day-pane
    >
      <header className="flex h-10 shrink-0 items-center px-3 font-medium text-[13px] text-ink leading-5">
        {dayTitle(day)}
      </header>
      {connected ? (
        <>
          <AllDayLane
            day={day}
            events={shown}
            rows={Math.max(
              1,
              shown.filter((event) => allDayOn(event, day)).length
            )}
          />
          <div className="min-h-0 flex-1 overflow-y-auto" ref={scrollToMorning}>
            <div className="flex">
              <HourGutter />
              <TimedColumn day={day} events={shown} timeZone={timeZone} />
            </div>
          </div>
        </>
      ) : (
        <p className="px-3 text-ink-muted text-xs leading-4">
          Connect Google Calendar in{" "}
          <Link className="text-ink underline" to="/settings/mailboxes">
            Mailboxes
          </Link>{" "}
          to see this day.
        </p>
      )}
    </aside>
  );
}
