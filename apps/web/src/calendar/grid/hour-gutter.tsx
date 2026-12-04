import { hourLabel } from "@avazal/ui/lib/time/time-label";
import { DAY_HEIGHT, HOUR_HEIGHT, HOURS } from "@/calendar/calendar-scale";

export function HourGutter() {
  return (
    <div className="relative w-11 shrink-0" style={{ height: DAY_HEIGHT }}>
      {HOURS.slice(1).map((hour) => (
        <span
          className="absolute right-2 -translate-y-1/2 whitespace-nowrap text-2xs text-ink-faint tabular-nums leading-3.5"
          key={hour}
          style={{ top: hour * HOUR_HEIGHT }}
        >
          {hourLabel(hour)}
        </span>
      ))}
    </div>
  );
}
