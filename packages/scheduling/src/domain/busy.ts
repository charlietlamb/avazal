import type {
  Availability,
  EventKind,
  EventTime,
} from "@avazal/schema/calendar";
import type { Interval } from "@avazal/schema/scheduling";
import { zonedInstant } from "@avazal/schema/zoned-time";

export type BusyWeight = "focus" | "hard" | "hold" | "soft";

export interface Busy {
  readonly interval: Interval;
  readonly weight: BusyWeight;
}

export interface CalendarBusySource {
  readonly availability: Availability;
  readonly declined: boolean;
  readonly kind: EventKind;
  readonly time: EventTime;
  readonly timeZone: string;
}

const KIND_WEIGHTS: Partial<Record<EventKind, BusyWeight>> = {
  avazalHold: "hold",
  focusTime: "focus",
  outOfOffice: "hard",
};

const localMidnight = (date: string, timeZone: string) => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return zonedInstant(
    { year, month, day, hour: 0, minute: 0 },
    timeZone
  ).getTime();
};

const intervalOf = (time: EventTime, timeZone: string): Interval =>
  time._tag === "Timed"
    ? { start: time.start.getTime(), end: time.end.getTime() }
    : {
        start: localMidnight(time.startDate, timeZone),
        end: localMidnight(time.endDate, timeZone),
      };

export const busyOf = (source: CalendarBusySource): Busy | undefined => {
  if (source.declined || source.kind === "workingLocation") {
    return;
  }
  return {
    interval: intervalOf(source.time, source.timeZone),
    weight:
      KIND_WEIGHTS[source.kind] ??
      (source.availability === "free" ? "soft" : "hard"),
  };
};
