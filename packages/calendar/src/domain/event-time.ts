import { CalendarDate, type EventTime } from "@avazal/schema/calendar/calendar";
import { parseLocalDate, zonedInstant } from "@avazal/schema/time/zoned-time";
import { Schema } from "effect";

export const GoogleEventTime = Schema.Struct({
  date: Schema.optional(Schema.String),
  dateTime: Schema.optional(Schema.String),
  timeZone: Schema.optional(Schema.String),
});
export type GoogleEventTime = typeof GoogleEventTime.Type;

const isCalendarDate = Schema.is(CalendarDate);

const instant = (value: string | undefined) => {
  const at = value === undefined ? Number.NaN : Date.parse(value);
  return Number.isNaN(at) ? undefined : new Date(at);
};

export const eventTimeOf = (
  start: GoogleEventTime,
  end: GoogleEventTime,
  calendarTimeZone: string
): EventTime | undefined => {
  if (isCalendarDate(start.date) && isCalendarDate(end.date)) {
    return { _tag: "AllDay", startDate: start.date, endDate: end.date };
  }
  const from = instant(start.dateTime);
  const to = instant(end.dateTime);
  if (from === undefined || to === undefined) {
    return;
  }
  return {
    _tag: "Timed",
    start: from,
    end: to,
    timeZone: start.timeZone ?? calendarTimeZone,
  };
};

export const localMidnight = (date: string, timeZone: string) =>
  zonedInstant(
    { ...parseLocalDate(date), hour: 0, minute: 0 },
    timeZone
  ).getTime();
