import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { HOUR_HEIGHT, timedBlocks } from "@/calendar/calendar-layout";
import { HourGrid } from "@/calendar/hour-grid";

const percent = (fraction: number) => `${fraction * 100}%`;

const clockTime = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(at);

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
