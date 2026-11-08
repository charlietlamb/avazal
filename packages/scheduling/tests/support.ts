import {
  type Interval,
  type SlotRequest,
  TimeZone,
  type Weekday,
  type WeeklyRange,
} from "@avazal/schema/calendar/scheduling";
import type { SchedulingRules } from "../src/domain/scheduling-rules";

export const zone = (name: string) => TimeZone.make(name);

export const at = (iso: string) => Date.parse(iso);

export const span = (from: string, to: string): Interval => ({
  start: at(from),
  end: at(to),
});

export const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);

export const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 16);

const WORKDAYS: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];

export const hours = (
  days: readonly Weekday[],
  fromHour: number,
  toHour: number
): WeeklyRange[] =>
  days.map((day) => ({ day, start: fromHour * 60, end: toHour * 60 }));

export const RULES: SchedulingRules = {
  bufferMinutes: 0,
  focusBlocks: [],
  holds: "free",
  minimumNoticeMinutes: 0,
  timeZone: zone("Europe/London"),
  workingHours: hours(WORKDAYS, 9, 17),
};

export const REQUEST: SlotRequest = {
  allowFocus: false,
  attendees: [],
  durationMinutes: 60,
  excludedDays: [],
  theirTimeZone: undefined,
  window: span("2026-11-02T00:00Z", "2026-11-03T00:00Z"),
};

export const NOW = at("2026-10-30T12:00Z");
