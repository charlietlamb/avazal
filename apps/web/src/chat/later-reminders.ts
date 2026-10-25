import type { LaterItem } from "@avazal/schema/chat-saved";
import {
  addDays,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/zoned-time";

const MINUTE_MS = 60_000;
const WEEK_DAYS = 7;
const MONDAY = 1;

export type ReminderPreset = "20m" | "1h" | "3h" | "tomorrow" | "nextWeek";

export const REMINDER_PRESETS: readonly {
  readonly label: string;
  readonly preset: ReminderPreset;
}[] = [
  { preset: "20m", label: "In 20 minutes" },
  { preset: "1h", label: "In 1 hour" },
  { preset: "3h", label: "In 3 hours" },
  { preset: "tomorrow", label: "Tomorrow" },
  { preset: "nextWeek", label: "Next week" },
];

const MINUTES: Readonly<Record<"20m" | "1h" | "3h", number>> = {
  "20m": 20,
  "1h": 60,
  "3h": 180,
};

const clockParts = (clock: string) => {
  const [hour = 9, minute = 0] = clock.split(":").map(Number);
  return { hour, minute };
};

export const reminderAt = (
  preset: ReminderPreset,
  now: Date,
  timeZone: string,
  reminderTime: string
) => {
  if (preset !== "tomorrow" && preset !== "nextWeek") {
    return new Date(now.getTime() + MINUTES[preset] * MINUTE_MS);
  }
  const today = localDateTime(now, timeZone);
  const ahead =
    preset === "tomorrow"
      ? 1
      : ((MONDAY - weekday(today) + WEEK_DAYS - 1) % WEEK_DAYS) + 1;
  return zonedInstant(
    { ...addDays(today, ahead), ...clockParts(reminderTime) },
    timeZone
  );
};

const formatters = new Map<string, Intl.DateTimeFormat>();

const format = (
  at: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string
) => {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  const cached =
    formatters.get(key) ??
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
  formatters.set(key, cached);
  return cached.format(at);
};

const clock = (at: Date, timeZone: string) =>
  format(at, { hour: "2-digit", minute: "2-digit", hour12: false }, timeZone);

const dayDistance = (at: Date, now: Date, timeZone: string) => {
  const target = localDateTime(at, timeZone);
  const today = localDateTime(now, timeZone);
  return Math.round(
    (Date.UTC(target.year, target.month - 1, target.day) -
      Date.UTC(today.year, today.month - 1, today.day)) /
      (MINUTE_MS * 60 * 24)
  );
};

const dayPart = (at: Date, now: Date, timeZone: string) => {
  const distance = dayDistance(at, now, timeZone);
  if (distance === 0) {
    return "Today";
  }
  if (distance === 1) {
    return "Tomorrow";
  }
  return Math.abs(distance) < WEEK_DAYS
    ? format(at, { weekday: "short" }, timeZone)
    : format(at, { day: "numeric", month: "short" }, timeZone);
};

export const reminderLabel = (
  remindAt: Date | null,
  now: Date,
  timeZone: string
) => {
  if (remindAt === null) {
    return "Remind me";
  }
  const when = `${dayPart(remindAt, now, timeZone)} ${clock(remindAt, timeZone)}`;
  return remindAt <= now ? `Overdue · ${when}` : when;
};

export const presetHint = (at: Date, now: Date, timeZone: string) =>
  `${dayPart(at, now, timeZone)} ${clock(at, timeZone)}`;

export const reminderId = (item: LaterItem) =>
  `${item.conversationId}:${item.messageId}:${item.remindAt?.toISOString() ?? ""}`;

export const dueReminders = (
  items: readonly LaterItem[],
  now: Date,
  fired: ReadonlySet<string>
) =>
  items.filter(
    (item) =>
      item.state === "in_progress" &&
      item.remindAt !== null &&
      item.remindAt <= now &&
      !fired.has(reminderId(item))
  );
