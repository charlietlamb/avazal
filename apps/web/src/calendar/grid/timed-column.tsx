import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { DAY_HEIGHT } from "@/calendar/calendar-scale";
import type { OfferBlock } from "@/calendar/events/offer-blocks";
import { HourGrid } from "@/calendar/grid/hour-grid";
import { NowLine } from "@/calendar/grid/now-line";
import { TimedEvent } from "@/calendar/grid/timed-event";
import { timedBlocks } from "@/calendar/layout/calendar-layout";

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
      {timedBlocks(events, day, timeZone).map((block) => (
        <TimedEvent
          block={block}
          key={block.event.id}
          now={now}
          timeZone={timeZone}
        />
      ))}
      {offers.map(({ height, slot, taken, top }) => (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0.5 overflow-hidden rounded-sm border border-dashed px-1.5 py-0.5 text-2xs leading-4",
            taken
              ? "border-warning-border bg-warning-surface text-warning-ink"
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
