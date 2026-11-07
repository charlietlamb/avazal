import {
  addDays,
  type LocalDate,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";

type SendPresetId = "laterToday" | "tomorrowMorning" | "mondayMorning";

export interface SendPreset {
  readonly at: Date;
  readonly id: SendPresetId;
  readonly label: string;
}

const LATER_TODAY_HOUR = 18;
const LATER_TODAY_CUTOFF_HOUR = 17;
const MORNING_HOUR = 8;
const MONDAY = 1;
const SUNDAY = 0;

const onDay = (date: LocalDate, hour: number, timeZone: string) =>
  zonedInstant({ ...date, hour, minute: 0 }, timeZone);

const daysUntilMonday = (today: LocalDate) =>
  (MONDAY - weekday(today) + 7) % 7 || 7;

export const sendPresets = (
  now: Date,
  timeZone: string
): readonly SendPreset[] => {
  const today = localDateTime(now, timeZone);
  const presets: SendPreset[] = [];
  if (today.hour < LATER_TODAY_CUTOFF_HOUR) {
    presets.push({
      id: "laterToday",
      label: "Later today",
      at: onDay(today, LATER_TODAY_HOUR, timeZone),
    });
  }
  presets.push({
    id: "tomorrowMorning",
    label: "Tomorrow morning",
    at: onDay(addDays(today, 1), MORNING_HOUR, timeZone),
  });
  if (weekday(today) !== SUNDAY) {
    presets.push({
      id: "mondayMorning",
      label: "Monday morning",
      at: onDay(addDays(today, daysUntilMonday(today)), MORNING_HOUR, timeZone),
    });
  }
  return presets;
};
