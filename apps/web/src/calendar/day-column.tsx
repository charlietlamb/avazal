import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { allDayOn, timedBlocks } from "@/calendar/calendar-layout";

export const HOUR_HEIGHT = 44;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const ALL_DAY_ROW = 22;

const percent = (fraction: number) => `${fraction * 100}%`;

const clockTime = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(at);

export function AllDayLane({
  day,
  events,
  rows,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly rows: number;
}) {
  return (
    <div
      className="flex flex-col gap-1 border-border border-b px-1 py-1"
      style={{ minHeight: rows * ALL_DAY_ROW + 8 }}
    >
      {events
        .filter((event) => allDayOn(event, day))
        .map((event) => (
          <span
            className="truncate rounded-sm border border-hairline bg-selected px-1.5 font-medium text-[11px] text-ink-body leading-[18px]"
            data-all-day={event.title}
            key={event.id}
          >
            {event.title}
          </span>
        ))}
    </div>
  );
}

function HourGrid() {
  return HOURS.map((hour) => (
    <div
      className="absolute inset-x-0 border-border-subtle border-t"
      key={hour}
      style={{ top: hour * HOUR_HEIGHT }}
    />
  ));
}

export function HourGutter() {
  return (
    <div
      className="relative w-11 shrink-0"
      style={{ height: 24 * HOUR_HEIGHT }}
    >
      {HOURS.slice(1).map((hour) => (
        <span
          className="absolute right-2 -translate-y-1/2 text-[10px] text-ink-faint tabular-nums leading-3"
          key={hour}
          style={{ top: hour * HOUR_HEIGHT }}
        >
          {String(hour).padStart(2, "0")}:00
        </span>
      ))}
    </div>
  );
}

export function TimedColumn({
  day,
  events,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly timeZone: string;
}) {
  return (
    <div
      className="relative min-w-0 flex-1 border-border border-l"
      style={{ height: 24 * HOUR_HEIGHT }}
    >
      <HourGrid />
      {timedBlocks(events, day, timeZone).map(
        ({ event, height, lane, lanes, top }) => (
          <div
            className={cn(
              "absolute overflow-hidden rounded-sm border px-1.5 py-0.5 text-[11px] leading-4",
              event.availability === "free"
                ? "border-hairline border-dashed bg-panel text-ink-muted"
                : "border-border bg-raised text-ink-body shadow-xs"
            )}
            data-event={event.title}
            key={event.id}
            style={{
              top: percent(top),
              height: percent(height),
              left: `calc(${percent(lane / lanes)} + 2px)`,
              width: `calc(${percent(1 / lanes)} - 4px)`,
            }}
          >
            <p className="truncate font-medium">{event.title}</p>
            {event.time._tag === "Timed" ? (
              <p className="truncate text-[10px] text-ink-muted tabular-nums">
                {clockTime(event.time.start, timeZone)}
              </p>
            ) : null}
          </div>
        )
      )}
    </div>
  );
}

export function DayColumn({
  day,
  events,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly timeZone: string;
}) {
  const rows = events.filter((event) => allDayOn(event, day)).length;
  return (
    <div className="flex min-w-0 flex-col">
      <AllDayLane day={day} events={events} rows={Math.max(rows, 1)} />
      <div className="flex">
        <HourGutter />
        <TimedColumn day={day} events={events} timeZone={timeZone} />
      </div>
    </div>
  );
}
