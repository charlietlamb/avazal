import { HOUR_HEIGHT, HOURS } from "@/calendar/calendar-layout";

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
