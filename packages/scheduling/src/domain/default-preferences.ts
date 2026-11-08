import type { SchedulingPreferences } from "@avazal/schema/calendar/scheduling";
import { TimeZone } from "@avazal/schema/calendar/scheduling";
import { Option } from "effect";
import { DEFAULT_WORKING_HOURS } from "./weekly-range";

export const UTC = TimeZone.make("UTC");

export const defaultPreferences = (
  timeZone: TimeZone
): SchedulingPreferences => ({
  timeZone,
  workingHours: DEFAULT_WORKING_HOURS,
  focusBlocks: [],
  meetingMinutes: 30,
  bufferMinutes: 10,
  minimumNoticeMinutes: 4 * 60,
  holds: "free",
});

export const fallbackTimeZone = (
  calendar: Option.Option<TimeZone>,
  browser: Option.Option<TimeZone>
): TimeZone =>
  Option.firstSomeOf([calendar, browser]).pipe(Option.getOrElse(() => UTC));
