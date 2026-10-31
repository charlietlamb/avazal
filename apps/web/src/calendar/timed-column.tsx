import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { clock24 } from "@avazal/ui/lib/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { DAY_HEIGHT, timedBlocks } from "@/calendar/calendar-layout";
import { EventBlock } from "@/calendar/event-block";
import { HourGrid } from "@/calendar/hour-grid";
import { NowLine } from "@/calendar/now-line";
import type { OfferBlock } from "@/calendar/offer-blocks";

const percent = (fraction: number) => `${fraction * 100}%`;

export function TimedColumn({
  day,
  events,
  now,
  offers = [],
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly now?: Date;
  readonly offers?: readonly OfferBlock[];
  readonly timeZone: string;
}) {
  return (
    <div
      className="relative min-w-0 flex-1 border-border border-l"
      style={{ height: DAY_HEIGHT }}
    >
      <HourGrid />
      {timedBlocks(events, day, timeZone).map(
        ({ event, height, lane, lanes, titleLines, top }) => (
          <EventBlock
            className={cn(
              "absolute overflow-hidden rounded-sm border px-1.5 pt-0.5 text-2xs leading-4",
              event.availability === "free"
                ? "border-hairline border-dashed bg-panel text-ink-muted"
                : "border-border bg-raised text-ink-body shadow-xs"
            )}
            data-event={event.title}
            eventId={event.id}
            key={event.id}
            style={{
              top: percent(top),
              height: percent(height),
              left: `calc(${percent(lane / lanes)} + 2px)`,
              width: `calc(${percent(1 / lanes)} - 4px)`,
            }}
          >
            <p
              className="line-clamp-1 break-words font-medium"
              style={{ WebkitLineClamp: titleLines }}
            >
              {event.title}
            </p>
            {event.time._tag === "Timed" ? (
              <p className="truncate text-3xs text-ink-muted tabular-nums">
                {clock24(event.time.start, timeZone)}
              </p>
            ) : null}
          </EventBlock>
        )
      )}
      {offers.map(({ height, slot, taken, top }) => (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0.5 overflow-hidden rounded-sm border border-dashed px-1.5 py-0.5 text-2xs leading-4",
            taken
              ? "border-warning-border bg-warning-surface text-warning-ink line-through"
              : "border-brand bg-selected text-brand-text"
          )}
          data-offer={slot.label}
          key={slot.label}
          style={{ top: percent(top), height: percent(height) }}
        >
          <p className="truncate font-medium">{taken ? "Booked" : "Offered"}</p>
        </div>
      ))}
      {now === undefined ? null : (
        <NowLine day={day} now={now} timeZone={timeZone} />
      )}
    </div>
  );
}
