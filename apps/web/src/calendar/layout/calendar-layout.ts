import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import {
  addDays,
  type LocalDate,
  localDateKey,
  localDateTime,
  parseLocalDate,
  weekday,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";
import { Schema } from "effect";
import { type EventShape, eventShape } from "@/calendar/events/event-shape";

const DAY_MINUTES = 24 * 60;
const MIN_BLOCK_MINUTES = 5;
const CAPTION_MINUTES = 9;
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
const NEXT_WEEK = /\bnext week\b/i;
const isCalendarDate = Schema.is(CalendarDate);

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
  return [
    monday,
    ...Array.from({ length: 6 }, (_, offset) => addDays(monday, offset + 1)),
  ] satisfies [LocalDate, ...LocalDate[]];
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
  if (NEXT_WEEK.test(text)) {
    const fromMonday = (day: number) => (day + 6) % 7;
    return addDays(today, 7 - fromMonday(weekday(today)) + fromMonday(target));
  }
  return addDays(today, (target - weekday(today) + 7) % 7);
};

export const localDateFromKey = (key: string): LocalDate | undefined => {
  if (!isCalendarDate(key)) {
    return;
  }
  const date = parseLocalDate(key);
  return localDateKey(addDays(date, 0)) === key ? date : undefined;
};

export const allDayOn = (event: CalendarEventView, day: LocalDate) => {
  if (event.time._tag !== "AllDay") {
    return false;
  }
  const key = localDateKey(day);
  return event.time.startDate <= key && key < event.time.endDate;
};

export const allDayRows = (
  events: readonly CalendarEventView[],
  days: readonly LocalDate[]
) =>
  Math.max(
    1,
    ...days.map((day) => events.filter((event) => allDayOn(event, day)).length)
  );

export interface TimedBlock {
  readonly caption: boolean;
  readonly event: CalendarEventView;
  readonly height: number;
  readonly lane: number;
  readonly lanes: number;
  readonly shape: EventShape;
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

const wallSpan = (start: Date, end: Date, window: CalendarWindow) => {
  const from = wallMinutes(start, window);
  const to = wallMinutes(end, window);
  const length =
    (Math.min(+end, +window.to) - Math.max(+start, +window.from)) / 60_000;
  return {
    start: from,
    end: to > from ? to : Math.min(DAY_MINUTES, from + length),
  };
};

export const wallPlacement = (
  start: Date,
  end: Date,
  day: LocalDate,
  timeZone: string
) => {
  const span = wallSpan(start, end, dayWindow(day, timeZone));
  return {
    top: span.start / DAY_MINUTES,
    height: (span.end - span.start) / DAY_MINUTES,
  };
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
              ...wallSpan(time.start, time.end, window),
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
  const starts = clusters.flat().map(({ start }) => start);
  const roomBelow = (end: number) =>
    !starts.some((start) => start >= end && start < end + CAPTION_MINUTES);
  return clusters.flatMap((cluster) => {
    const lanes = Math.max(...cluster.map(({ lane }) => lane)) + 1;
    return cluster.map(({ event, start, end, lane }) => {
      const shape = eventShape(end - start);
      return {
        caption: shape.density === "bar" && lanes === 1 && roomBelow(end),
        event,
        top: start / DAY_MINUTES,
        height: (end - start) / DAY_MINUTES,
        lane,
        lanes,
        shape,
      };
    });
  });
};
