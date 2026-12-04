import type { DraftTimes } from "@avazal/schema/mail/ai";
import { addDays, type LocalDate } from "@avazal/schema/time/zoned-time";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  calendarEventsQuery,
  calendarsQuery,
} from "@/calendar/calendar-queries";
import { relativeDay } from "@/calendar/calendar-range";
import {
  EventColorsContext,
  eventColors,
} from "@/calendar/events/event-colors";
import { offerBlocks } from "@/calendar/events/offer-blocks";
import { DayColumn } from "@/calendar/grid/day-column";
import { DayStrip } from "@/calendar/grid/day-strip";
import { dayWindow } from "@/calendar/layout/calendar-layout";
import { DraftTimesFooter } from "@/calendar/layout/draft-times-footer";
import { browserTimeZone } from "@/lib/browser-time-zone";

const dayTitle = (day: LocalDate) => formatLocalDay(day, "EEEE d");

export function ThreadDayPane({
  initialDay,
  times,
  today,
}: {
  readonly initialDay: LocalDate;
  readonly times: DraftTimes | null;
  readonly today: LocalDate;
}) {
  const [day, setDay] = useState(initialDay);
  const timeZone = browserTimeZone();
  const calendars = useQuery(calendarsQuery());
  const events = useQuery(calendarEventsQuery(dayWindow(day, timeZone)));
  const connected = calendars.data === undefined || calendars.data.length > 0;
  if (!connected) {
    return (
      <p className="px-4 py-3 text-ink-muted text-xs leading-4">
        Connect Google Calendar in{" "}
        <Link className="text-ink underline" to="/w/settings/mailboxes">
          Mailboxes
        </Link>{" "}
        to see your day next to the thread.
      </p>
    );
  }
  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-2 pr-3 pl-4 tabular-nums">
        <h2 className="font-semibold text-ink text-sm leading-4.5">
          {dayTitle(day)}
        </h2>
        <span className="text-ink-faint text-label leading-4">
          {relativeDay(day, today)}
        </span>
        <span className="ml-auto flex gap-0.5">
          <IconButton
            aria-label="Previous day"
            className="text-icon"
            look="mail"
            onClick={() => setDay(addDays(day, -1))}
          >
            <CaretLeftIcon />
          </IconButton>
          <IconButton
            aria-label="Next day"
            className="text-icon"
            look="mail"
            onClick={() => setDay(addDays(day, 1))}
          >
            <CaretRightIcon />
          </IconButton>
        </span>
      </div>
      <DayStrip day={day} onDay={setDay} today={today} />
      <EventColorsContext value={eventColors(calendars.data ?? [])}>
        <DayColumn
          day={day}
          events={events.data ?? []}
          offers={offerBlocks(times, day, timeZone)}
          timeZone={timeZone}
        />
      </EventColorsContext>
      <DraftTimesFooter times={times} />
    </>
  );
}
