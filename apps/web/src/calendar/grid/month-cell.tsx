import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { clock24 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";

import { CalendarDateNumber } from "@/calendar/grid/calendar-date-number";

const SHOWN = 3;

export function MonthCell({
  day,
  events,
  inMonth,
  isToday,
  onOpen,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly events: readonly CalendarEventView[];
  readonly inMonth: boolean;
  readonly isToday: boolean;
  readonly onOpen: () => void;
  readonly timeZone: string;
}) {
  const hidden = events.length - SHOWN;
  return (
    <button
      className={cn(
        "flex min-h-0 min-w-0 flex-col gap-0.5 overflow-hidden border-border border-t border-l p-1 text-left outline-none hover:bg-selected/40",
        FOCUS_RING_INSET
      )}
      onClick={onOpen}
      type="button"
    >
      <CalendarDateNumber
        aria-current={isToday ? "date" : undefined}
        className={cn(
          "mb-0.5 self-start font-medium text-2xs tabular-nums leading-3.5",
          inMonth ? "text-ink-secondary" : "text-ink-ghost"
        )}
        today={isToday}
      >
        <span aria-hidden>{day.day}</span>
        <span className="sr-only">{formatLocalDay(day, "EEEE d MMMM")}</span>
      </CalendarDateNumber>
      {events.slice(0, SHOWN).map((event) => (
        <span
          className={cn(
            "flex h-4 shrink-0 items-center gap-1 truncate rounded-xs px-1 text-2xs leading-3.5",
            event.time._tag === "AllDay"
              ? "bg-selected text-ink-body"
              : "text-ink-muted"
          )}
          data-event={event.title}
          key={event.id}
        >
          {event.time._tag === "Timed" ? (
            <span className="shrink-0 text-ink-faint tabular-nums">
              {clock24(event.time.start, timeZone)}
            </span>
          ) : null}
          <span className="truncate">{event.title}</span>
        </span>
      ))}
      {hidden > 0 ? (
        <span className="px-1 text-2xs text-ink-faint leading-3.5">
          +{hidden} more
        </span>
      ) : null}
    </button>
  );
}
