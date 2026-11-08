import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { isSameDay } from "@/calendar/calendar-range";
import { localToday, wallPlacement } from "@/calendar/layout/calendar-layout";

const MINUTE_MS = 60_000;

export function NowLine({
  day,
  now,
  timeZone,
}: {
  readonly day: LocalDate;
  readonly now: Date;
  readonly timeZone: string;
}) {
  if (!isSameDay(localToday(now, timeZone), day)) {
    return null;
  }
  const { top } = wallPlacement(
    now,
    new Date(now.getTime() + MINUTE_MS),
    day,
    timeZone
  );
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 z-10 h-px bg-brand ring-1 ring-panel"
      data-now-line
      style={{ top: `${top * 100}%` }}
    >
      <span className="absolute -top-0.75 -left-0.75 size-1.75 rounded-full bg-brand" />
    </div>
  );
}
