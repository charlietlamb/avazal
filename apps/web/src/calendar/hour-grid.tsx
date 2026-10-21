import { HOUR_HEIGHT, HOURS } from "@/calendar/calendar-layout";

export function HourGrid() {
  return HOURS.map((hour) => (
    <div
      className="absolute inset-x-0 border-border-subtle border-t"
      key={hour}
      style={{ top: hour * HOUR_HEIGHT }}
    />
  ));
}
