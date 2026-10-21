import type { DraftTimes } from "@avazal/schema/mail-ai";
import { browserTimeZone, type LocalDate } from "@avazal/schema/zoned-time";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { dayWindow, formatDay } from "@/calendar/calendar-layout";
import {
  calendarEventsQuery,
  calendarsQuery,
} from "@/calendar/calendar-queries";
import { DayColumn } from "@/calendar/day-column";
import { offerBlocks } from "@/calendar/offer-blocks";

const dayTitle = (day: LocalDate) =>
  formatDay(day, { weekday: "long", day: "numeric", month: "short" });

export function ThreadDayPane({
  day,
  times,
}: {
  readonly day: LocalDate;
  readonly times: DraftTimes | null;
}) {
  const timeZone = browserTimeZone();
  const calendars = useQuery(calendarsQuery());
  const events = useQuery(calendarEventsQuery(dayWindow(day, timeZone)));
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
        <DayColumn
          day={day}
          events={events.data ?? []}
          offers={offerBlocks(times, day, timeZone)}
          timeZone={timeZone}
        />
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
