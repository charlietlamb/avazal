import type { Interval } from "./interval";
import type { Weekday, WeeklyRange } from "./weekly-range";

export interface SlotRequest {
  readonly allowFocus: boolean;
  readonly attendees: readonly string[];
  readonly durationMinutes: number;
  readonly excludedDays: readonly Weekday[];
  readonly theirTimeZone: string | undefined;
  readonly window: Interval;
}

export interface SchedulingRules {
  readonly bufferMinutes: number;
  readonly focusBlocks: readonly WeeklyRange[];
  readonly holds: "busy" | "free";
  readonly minimumNoticeMinutes: number;
  readonly timeZone: string;
  readonly workingHours: readonly WeeklyRange[];
}

export type RejectionReason =
  | "buffer"
  | "busy"
  | "excludedDay"
  | "focus"
  | "notice"
  | "outsideHours";

export interface Rejection {
  readonly interval: Interval;
  readonly reason: RejectionReason;
}

export interface SlotResult {
  readonly rejected: readonly Rejection[];
  readonly slots: readonly Interval[];
}
