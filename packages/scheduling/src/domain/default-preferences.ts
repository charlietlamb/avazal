import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { TimeZone } from "@avazal/schema/scheduling";
import { Option, Schema } from "effect";
import { DEFAULT_WORKING_HOURS } from "./weekly-range";

const UTC = Schema.decodeSync(TimeZone)("UTC");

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
  Option.getOrElse(
    Option.orElse(calendar, () => browser),
    () => UTC
  );
