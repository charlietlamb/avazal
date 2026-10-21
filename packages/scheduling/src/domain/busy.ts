import type {
  Availability,
  CalendarDate,
  EventKind,
  EventTime,
} from "@avazal/schema/calendar";
import type { HoldVisibility, Interval } from "@avazal/schema/scheduling";
import { instantAt } from "./weekly-range";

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

export const localMidnight = (date: CalendarDate, timeZone: string) => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return instantAt({ year, month, day }, 0, timeZone);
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

export const blockingWeights = (
  holds: HoldVisibility
): ReadonlySet<BusyWeight> =>
  new Set(holds === "busy" ? ["hard", "hold"] : ["hard"]);

export const intervalsWeighted = (
  busy: readonly Busy[],
  weights: ReadonlySet<BusyWeight>
): Interval[] =>
  busy
    .filter(({ weight }) => weights.has(weight))
    .map(({ interval }) => interval);
