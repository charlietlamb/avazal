import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { type LocalDate, localDateKey } from "@avazal/schema/time/zoned-time";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { eventsOn, isSameDay } from "@/calendar/calendar-range";
import { MonthCell } from "@/calendar/grid/month-cell";

export function MonthView({
  date,
  days,
  events,
  onDay,
  timeZone,
  today,
}: {
  readonly date: LocalDate;
  readonly days: readonly LocalDate[];
  readonly events: readonly CalendarEventView[];
  readonly onDay: (day: LocalDate) => void;
  readonly timeZone: string;
  readonly today: LocalDate;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-month-view>
      <div className="grid shrink-0 grid-cols-7">
        {days.slice(0, 7).map((day) => (
          <p
            className="px-2 py-1.5 font-medium text-ink-faint text-xs leading-4"
            key={localDateKey(day)}
          >
            {formatLocalDay(day, "EEE")}
          </p>
        ))}
      </div>
      <div className="-ml-px grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
        {days.map((day) => (
          <MonthCell
            day={day}
            events={eventsOn(events, day, timeZone)}
            inMonth={day.month === date.month}
            isToday={isSameDay(day, today)}
            key={localDateKey(day)}
            onOpen={() => onDay(day)}
            timeZone={timeZone}
          />
        ))}
      </div>
    </div>
  );
}
