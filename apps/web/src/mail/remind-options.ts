import { DateTime } from "effect";
import { nextWeekMorning } from "@/mail/mail-time";

export interface RemindOption {
  readonly at: DateTime.Utc;
  readonly label: string;
}

const NO_REPLY_DAYS = 3;

export const morningIn = (now: DateTime.Utc, days: number) =>
  DateTime.setPartsUtc(DateTime.add(now, { days }), {
    hours: 9,
    minutes: 0,
    seconds: 0,
    millis: 0,
  });

export const laterReminders = (now: DateTime.Utc): readonly RemindOption[] => [
  { label: "Remind me next week", at: nextWeekMorning(now) },
  {
    label: `Remind me if no reply in ${NO_REPLY_DAYS} days`,
    at: morningIn(now, NO_REPLY_DAYS),
  },
];
