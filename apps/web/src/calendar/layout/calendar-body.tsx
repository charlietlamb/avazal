import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { LocalDate } from "@avazal/schema/time/zoned-time";
import type { CalendarPlace } from "@/calendar/calendar-range";
import { MonthView } from "@/calendar/grid/month-view";
import { WeekView } from "@/calendar/grid/week-view";

export function CalendarBody({
  date,
  days,
  events,
  now,
  onPlace,
  timeZone,
  today,
  view,
  workStart,
}: CalendarPlace & {
  readonly days: readonly LocalDate[];
  readonly events: readonly CalendarEventView[];
  readonly now: Date;
  readonly onPlace: (place: CalendarPlace) => void;
  readonly timeZone: string;
  readonly today: LocalDate;
  readonly workStart?: number;
}) {
  if (view === "month") {
    return (
      <MonthView
        date={date}
        days={days}
        events={events}
        onDay={(day) => onPlace({ view: "day", date: day })}
        timeZone={timeZone}
        today={today}
      />
    );
  }
  return (
    <WeekView
      days={days}
      events={events}
      now={now}
      timeZone={timeZone}
      today={today}
      workStart={workStart}
    />
  );
}
