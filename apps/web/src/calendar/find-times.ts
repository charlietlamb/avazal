import type { Interval, SlotRequest } from "@avazal/schema/scheduling";
import type { CalendarWindow } from "@/calendar/calendar-layout";

const DAY_MS = 86_400_000;
const MAX_WINDOW_DAYS = 31;
const MAX_ATTENDEES = 50;
const ATTENDEE_SEPARATOR = /[\s,;]+/;

export const MEETING_DURATIONS = [15, 30, 45, 60, 90] as const;

export const SLOTS_SHOWN = 8;

export interface FindTimesValues {
  readonly attendees: string;
  readonly durationMinutes: string;
}

export const parseAttendees = (text: string): readonly string[] => [
  ...new Set(
    text
      .split(ATTENDEE_SEPARATOR)
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part.includes("@"))
  ),
];

export const searchWindow = (
  window: CalendarWindow,
  now: Date
): Interval | null => {
  const start = Math.max(window.from.getTime(), now.getTime());
  const end = Math.min(window.to.getTime(), start + MAX_WINDOW_DAYS * DAY_MS);
  return end > start ? { start, end } : null;
};

export const slotRequest = (
  values: FindTimesValues,
  window: Interval
): SlotRequest => ({
  window,
  durationMinutes: Number(values.durationMinutes),
  excludedDays: [],
  attendees: parseAttendees(values.attendees).slice(0, MAX_ATTENDEES),
  allowFocus: false,
});

export const slotLabel = (slot: Interval, timeZone: string) => {
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  }).format(slot.start);
  const clock = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).formatRange(slot.start, slot.end);
  return `${day}, ${clock}`;
};
