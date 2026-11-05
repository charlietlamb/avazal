import { Fragment } from "react";
import { HOUR_HEIGHT, HOURS } from "@/calendar/calendar-scale";

const HALF = 0.5;

export function HourGrid() {
  return HOURS.map((hour) => (
    <Fragment key={hour}>
      <div
        className="absolute inset-x-0 border-border-subtle border-t"
        style={{ top: hour * HOUR_HEIGHT }}
      />
      <div
        className="absolute inset-x-0 border-alpha-4 border-t"
        style={{ top: (hour + HALF) * HOUR_HEIGHT }}
      />
    </Fragment>
  ));
}
