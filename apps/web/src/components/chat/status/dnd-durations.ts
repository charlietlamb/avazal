import {
  addDays,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/zoned-time";
import { dayOffset, formatIn } from "@avazal/ui/lib/format-date";
import { chatClock } from "@/chat/chat-time";

const MINUTE_MS = 60_000;
const MORNING = { hour: 9, minute: 0 } as const;
const MONDAY = 1;
const WEEK_DAYS = 7;

export const DND_DURATIONS = [
  "30m",
  "1h",
  "2h",
  "tomorrow",
  "next-week",
] as const;
export type DndDuration = (typeof DND_DURATIONS)[number];

export const DND_LABEL: Readonly<Record<DndDuration, string>> = {
  "30m": "For 30 minutes",
  "1h": "For 1 hour",
  "2h": "For 2 hours",
  tomorrow: "Until tomorrow",
  "next-week": "Until next week",
};

const DND_MINUTES: Readonly<Partial<Record<DndDuration, number>>> = {
  "30m": 30,
  "1h": 60,
  "2h": 120,
};

export const dndUntil = (
  duration: DndDuration,
  now: Date,
  timeZone: string
): Date => {
  const minutes = DND_MINUTES[duration];
  if (minutes !== undefined) {
    return new Date(now.getTime() + minutes * MINUTE_MS);
  }
  const today = localDateTime(now, timeZone);
  const days =
    duration === "tomorrow"
      ? 1
      : (WEEK_DAYS + MONDAY - weekday(today)) % WEEK_DAYS || WEEK_DAYS;
  return zonedInstant({ ...addDays(today, days), ...MORNING }, timeZone);
};

export const dndEndLabel = (until: Date, now: Date, timeZone: string) => {
  const clock = chatClock(until, timeZone);
  return dayOffset(until, now, timeZone) > 1
    ? `${formatIn(until, "EEE", timeZone)} ${clock}`
    : clock;
};

export const isPaused = (until: Date | null | undefined, now: Date) =>
  until !== null && until !== undefined && until.getTime() > now.getTime();
