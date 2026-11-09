import { localMidnight } from "@avazal/calendar/domain/event-time";
import type {
  Availability,
  EventKind,
  EventTime,
} from "@avazal/schema/calendar/calendar";
import type { Interval } from "@avazal/schema/calendar/scheduling";

export type BusyWeight = "focus" | "hard" | "soft";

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
  focusTime: "focus",
  outOfOffice: "hard",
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

export const BLOCKING: ReadonlySet<BusyWeight> = new Set(["hard"]);

export const intervalsWeighted = (
  busy: readonly Busy[],
  weights: ReadonlySet<BusyWeight>
): Interval[] =>
  busy
    .filter(({ weight }) => weights.has(weight))
    .map(({ interval }) => interval);
