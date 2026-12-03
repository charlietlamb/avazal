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
