import type { SchedulingPreferences } from "@avazal/schema/calendar/scheduling";

export type SchedulingRules = Pick<
  SchedulingPreferences,
  | "bufferMinutes"
  | "focusBlocks"
  | "minimumNoticeMinutes"
  | "timeZone"
  | "workingHours"
>;
