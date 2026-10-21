import type { LocalDate } from "@avazal/schema/zoned-time";
import { localToday, wallPlacement } from "@/calendar/calendar-layout";
import { isSameDay } from "@/calendar/calendar-range";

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
      className="pointer-events-none absolute inset-x-0 z-10 h-px bg-brand"
      data-now-line
      style={{ top: `${top * 100}%` }}
    >
      <span className="absolute -top-[3px] -left-[3px] size-[7px] rounded-full bg-brand" />
    </div>
  );
}
