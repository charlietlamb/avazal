import type { SchedulingPreferences } from "@avazal/schema/calendar/scheduling";

export type SchedulingRules = Pick<
  SchedulingPreferences,
  | "bufferMinutes"
  | "focusBlocks"
  | "holds"
  | "minimumNoticeMinutes"
  | "timeZone"
  | "workingHours"
>;
