import { type LocalDate, localDateKey } from "@avazal/schema/zoned-time";
import { cn } from "@avazal/ui/lib/utils";
import { formatDay } from "@/calendar/calendar-layout";
import type { MiniDayTone } from "@/calendar/mini-month-grid";

const TONE: Record<MiniDayTone, string> = {
  outside: "text-ink-ghost",
  inside: "text-ink-muted",
  current: "text-ink-body",
  today: "font-semibold text-primary-foreground",
};

export function MiniMonthDay({
  day,
  onPick,
  tone,
}: {
  readonly day: LocalDate;
  readonly onPick: (day: LocalDate) => void;
  readonly tone: MiniDayTone;
}) {
  return (
    <button
      aria-current={tone === "today" ? "date" : undefined}
      aria-label={formatDay(day, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })}
      className="group/day flex h-6.5 w-7.5 shrink-0 items-center justify-center text-2xs tabular-nums leading-3.5 outline-hidden"
      data-day={localDateKey(day)}
      onClick={() => onPick(day)}
      type="button"
    >
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full group-hover/day:text-ink group-focus-visible/day:ring-2 group-focus-visible/day:ring-ring",
          tone === "today" &&
            "bg-brand group-hover/day:text-primary-foreground",
          TONE[tone]
        )}
      >
        {day.day}
      </span>
    </button>
  );
}
