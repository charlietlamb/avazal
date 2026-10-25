import type { LaterItem } from "@avazal/schema/chat-saved";
import {
  addDays,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/zoned-time";
import { dayClock } from "@/chat/saved-time";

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

export const reminderLabel = (
  remindAt: Date | null,
  now: Date,
  timeZone: string
) => {
  if (remindAt === null) {
    return "Remind me";
  }
  const when = dayClock(remindAt, now, timeZone);
  return remindAt <= now ? `Overdue · ${when}` : when;
};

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
