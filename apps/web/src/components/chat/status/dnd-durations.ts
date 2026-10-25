import { atWallTime, wallClock } from "@/components/chat/status/zoned-time";

const MINUTE_MS = 60_000;
const MORNING = { hour: 9 } as const;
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
  "30m": "30 minutes",
  "1h": "1 hour",
  "2h": "2 hours",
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
  if (duration === "tomorrow") {
    return atWallTime(now, timeZone, { ...MORNING, addDays: 1 });
  }
  const weekday = wallClock(now, timeZone).weekday;
  const toMonday = (WEEK_DAYS + MONDAY - weekday) % WEEK_DAYS || WEEK_DAYS;
  return atWallTime(now, timeZone, { ...MORNING, addDays: toMonday });
};

export const isPaused = (until: Date | null | undefined, now: Date) =>
  until !== null && until !== undefined && until.getTime() > now.getTime();
