import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { formatDay } from "@/calendar/calendar-layout";

const SHOWN = 3;

const clockTime = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(at);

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
      className="flex min-h-0 min-w-0 flex-col gap-0.5 overflow-hidden border-border border-t border-l p-1 text-left outline-none hover:bg-selected/40 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset"
      onClick={onOpen}
      type="button"
    >
      <span
        aria-current={isToday ? "date" : undefined}
        className={cn(
          "mb-0.5 flex h-[18px] min-w-[18px] items-center justify-center self-start rounded-full px-1 font-medium text-[11px] tabular-nums leading-[14px]",
          inMonth ? "text-ink-secondary" : "text-ink-ghost",
          isToday && "bg-brand text-primary-foreground"
        )}
      >
        <span aria-hidden>{day.day}</span>
        <span className="sr-only">
          {formatDay(day, { weekday: "long", day: "numeric", month: "long" })}
        </span>
      </span>
      {events.slice(0, SHOWN).map((event) => (
        <span
          className={cn(
            "flex h-4 shrink-0 items-center gap-1 truncate rounded-[3px] px-1 text-[11px] leading-[14px]",
            event.time._tag === "AllDay"
              ? "bg-selected text-ink-body"
              : "text-ink-muted"
          )}
          data-event={event.title}
          key={event.id}
        >
          {event.time._tag === "Timed" ? (
            <span className="shrink-0 text-ink-faint tabular-nums">
              {clockTime(event.time.start, timeZone)}
            </span>
          ) : null}
          <span className="truncate">{event.title}</span>
        </span>
      ))}
      {hidden > 0 ? (
        <span className="px-1 text-[11px] text-ink-faint leading-[14px]">
          +{hidden} more
        </span>
      ) : null}
    </button>
  );
}
