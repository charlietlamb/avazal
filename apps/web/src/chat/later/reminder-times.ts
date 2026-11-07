import { clock12 } from "@avazal/ui/lib/time/time-label";

const FIRST_HOUR = 6;
const LAST_HOUR = 20;

const REMINDER_TIMES: readonly string[] = Array.from(
  { length: LAST_HOUR - FIRST_HOUR + 1 },
  (_, index) => `${String(index + FIRST_HOUR).padStart(2, "0")}:00`
);

export const reminderTimes = (current: string): readonly string[] =>
  REMINDER_TIMES.includes(current)
    ? REMINDER_TIMES
    : [...REMINDER_TIMES, current].toSorted();

export const reminderClock = (value: string) => {
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  return clock12(new Date(2000, 0, 1, hour, minute));
};
