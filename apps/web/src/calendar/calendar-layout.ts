import type { CalendarEventView } from "@avazal/schema/calendar-api";
import {
  addDays,
  type LocalDate,
  localDateKey,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/zoned-time";

const DAY_MINUTES = 24 * 60;
const MIN_BLOCK_MINUTES = 15;
const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
const WEEKDAY_PATTERN = new RegExp(`\\b(${WEEKDAYS.join("|")})\\b`, "i");

export interface CalendarWindow {
  readonly from: Date;
  readonly timeZone: string;
  readonly to: Date;
}

const midnight = (day: LocalDate, timeZone: string) =>
  zonedInstant({ ...day, hour: 0, minute: 0 }, timeZone);

export const dayWindow = (
  day: LocalDate,
  timeZone: string
): CalendarWindow => ({
  from: midnight(day, timeZone),
  to: midnight(addDays(day, 1), timeZone),
  timeZone,
});

export const weekDays = (day: LocalDate) => {
  const monday = addDays(day, -((weekday(day) + 6) % 7));
  return Array.from({ length: 7 }, (_, offset) => addDays(monday, offset));
};

export const weekWindow = (
  day: LocalDate,
  timeZone: string
): CalendarWindow => {
  const [monday = day] = weekDays(day);
  return {
    from: midnight(monday, timeZone),
    to: midnight(addDays(monday, 7), timeZone),
    timeZone,
  };
};

export const localToday = (now: Date, timeZone: string): LocalDate => {
  const { year, month, day } = localDateTime(now, timeZone);
  return { year, month, day };
};

export const mentionedDay = (
  text: string,
  now: Date,
  timeZone: string
): LocalDate | undefined => {
  const name = WEEKDAY_PATTERN.exec(text)?.[1]?.toLowerCase();
  if (name === undefined) {
    return;
  }
  const today = localToday(now, timeZone);
  const target = WEEKDAYS.indexOf(name as (typeof WEEKDAYS)[number]);
  return addDays(today, (target - weekday(today) + 7) % 7);
};

export const allDayOn = (event: CalendarEventView, day: LocalDate) => {
  if (event.time._tag !== "AllDay") {
    return false;
  }
  const key = localDateKey(day);
  return event.time.startDate <= key && key < event.time.endDate;
};

export interface TimedBlock {
  readonly event: CalendarEventView;
  readonly height: number;
  readonly lane: number;
  readonly lanes: number;
  readonly top: number;
}

const wallMinutes = (at: Date, window: CalendarWindow) => {
  if (at <= window.from) {
    return 0;
  }
  if (at >= window.to) {
    return DAY_MINUTES;
  }
  const { hour, minute } = localDateTime(at, window.timeZone);
  return hour * 60 + minute;
};

interface Placed {
  readonly end: number;
  readonly event: CalendarEventView;
  readonly lane: number;
  readonly start: number;
}

const spans = (events: readonly CalendarEventView[], window: CalendarWindow) =>
  events
    .flatMap(({ time, ...rest }) =>
      time._tag === "Timed" && time.start < window.to && time.end > window.from
        ? [
            {
              event: { ...rest, time },
              start: wallMinutes(time.start, window),
              end: wallMinutes(time.end, window),
            },
          ]
        : []
    )
    .sort(
      (left, right) =>
        left.start - right.start ||
        right.end - left.end ||
        left.event.title.localeCompare(right.event.title)
    );

export const timedBlocks = (
  events: readonly CalendarEventView[],
  day: LocalDate,
  timeZone: string
): TimedBlock[] => {
  const clusters: Placed[][] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  for (const span of spans(events, dayWindow(day, timeZone))) {
    const end = Math.min(
      DAY_MINUTES,
      Math.max(span.end, span.start + MIN_BLOCK_MINUTES)
    );
    if (span.start >= clusterEnd) {
      clusters.push([]);
      laneEnds = [];
    }
    const free = laneEnds.findIndex((laneEnd) => laneEnd <= span.start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = end;
    clusterEnd = Math.max(clusterEnd, end);
    clusters.at(-1)?.push({ event: span.event, start: span.start, end, lane });
  }
  return clusters.flatMap((cluster) => {
    const lanes = Math.max(...cluster.map(({ lane }) => lane)) + 1;
    return cluster.map(({ event, start, end, lane }) => ({
      event,
      top: start / DAY_MINUTES,
      height: (end - start) / DAY_MINUTES,
      lane,
      lanes,
    }));
  });
};
