import { calendarEvent } from "@avazal/db/schema";
import {
  CalendarDate,
  EventKind,
  type EventTime,
} from "@avazal/schema/calendar";
import { Schema } from "effect";

export const storedEventTimeFields = {
  timeKind: calendarEvent.timeKind,
  startsAt: calendarEvent.startsAt,
  endsAt: calendarEvent.endsAt,
  timeZone: calendarEvent.timeZone,
  startDate: calendarEvent.startDate,
  endDate: calendarEvent.endDate,
};

type StoredEventTime = Pick<
  typeof calendarEvent.$inferSelect,
  keyof typeof storedEventTimeFields
>;

export const storedEventTimeColumns = (time: EventTime): StoredEventTime =>
  time._tag === "Timed"
    ? {
        timeKind: "Timed",
        startsAt: time.start,
        endsAt: time.end,
        timeZone: time.timeZone,
        startDate: null,
        endDate: null,
      }
    : {
        timeKind: "AllDay",
        startsAt: null,
        endsAt: null,
        timeZone: null,
        startDate: time.startDate,
        endDate: time.endDate,
      };

export const storedEventTime = (
  row: StoredEventTime
): EventTime | undefined => {
  if (row.timeKind === "Timed") {
    return row.startsAt && row.endsAt
      ? {
          _tag: "Timed",
          start: row.startsAt,
          end: row.endsAt,
          timeZone: row.timeZone ?? "UTC",
        }
      : undefined;
  }
  return row.startDate && row.endDate
    ? {
        _tag: "AllDay",
        startDate: CalendarDate.make(row.startDate),
        endDate: CalendarDate.make(row.endDate),
      }
    : undefined;
};

const isEventKind = Schema.is(EventKind);

export const storedEventKind = (kind: string): EventKind =>
  isEventKind(kind) ? kind : "default";
