import {
  addDays,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";

const MINUTE_MS = 60_000;
const END_OF_DAY = { hour: 23, minute: 59 } as const;
const SUNDAY = 0;
const WEEK_DAYS = 7;

export const CLEAR_AFTER = [
  "never",
  "30m",
  "1h",
  "4h",
  "today",
  "week",
] as const;
export type ClearAfter = (typeof CLEAR_AFTER)[number];

export const CLEAR_AFTER_LABEL: Readonly<Record<ClearAfter, string>> = {
  never: "Don't clear",
  "30m": "30 minutes",
  "1h": "1 hour",
  "4h": "4 hours",
  today: "Today",
  week: "This week",
};

const CLEAR_AFTER_MINUTES: Readonly<Partial<Record<ClearAfter, number>>> = {
  "30m": 30,
  "1h": 60,
  "4h": 240,
};

export const STATUS_TEXT_MAX = 100;

export interface StatusPreset {
  readonly clearAfter: ClearAfter;
  readonly emoji: string;
  readonly text: string;
}

export const STATUS_PRESETS: readonly StatusPreset[] = [
  { emoji: ":calendar:", text: "In a meeting", clearAfter: "1h" },
  { emoji: ":bus:", text: "Commuting", clearAfter: "30m" },
  { emoji: ":face_with_thermometer:", text: "Out sick", clearAfter: "today" },
  { emoji: ":palm_tree:", text: "Vacationing", clearAfter: "never" },
];

export const DEFAULT_STATUS_EMOJI = ":speech_balloon:";

export const statusExpiresAt = (
  clearAfter: ClearAfter,
  now: Date,
  timeZone: string
): Date | null => {
  const minutes = CLEAR_AFTER_MINUTES[clearAfter];
  if (minutes !== undefined) {
    return new Date(now.getTime() + minutes * MINUTE_MS);
  }
  const today = localDateTime(now, timeZone);
  switch (clearAfter) {
    case "today":
      return zonedInstant({ ...today, ...END_OF_DAY }, timeZone);
    case "week": {
      const toSunday = (WEEK_DAYS + SUNDAY - weekday(today)) % WEEK_DAYS;
      return zonedInstant(
        { ...addDays(today, toSunday), ...END_OF_DAY },
        timeZone
      );
    }
    default:
      return null;
  }
};
