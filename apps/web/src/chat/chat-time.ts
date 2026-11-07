import { sameDayIn } from "@avazal/ui/lib/time/format-date";
import {
  clock12,
  dayKey,
  dayLabel,
  weekday,
  weekdayName,
} from "@avazal/ui/lib/time/time-label";

const DAY_MS = 86_400_000;
const WEEK_DAYS = 6;

const listDay = (at: Date, now: Date, timeZone?: string) => {
  const near =
    sameDayIn(at, now, timeZone) ||
    sameDayIn(at, new Date(now.getTime() - DAY_MS), timeZone);
  return near || now.getTime() - at.getTime() >= WEEK_DAYS * DAY_MS
    ? dayLabel(at, now, timeZone)
    : weekdayName(at, timeZone);
};

export const stampTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? clock12(at, timeZone)
    : `${dayLabel(at, now, timeZone)} ${clock12(at, timeZone)}`;

export const replyStamp = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? `today at ${clock12(at, timeZone)}`
    : `${dayLabel(at, now, timeZone)} at ${clock12(at, timeZone)}`;

export const activityTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone) ? clock12(at, timeZone) : weekday(at, timeZone);

export interface DayGroup<Item> {
  readonly items: readonly Item[];
  readonly key: string;
  readonly label: string;
}

export const groupByDay = <Item>(
  items: readonly Item[],
  atOf: (item: Item) => Date,
  now: Date,
  timeZone?: string
): readonly DayGroup<Item>[] => {
  const days: DayGroup<Item>[] = [];
  for (const item of items) {
    const at = atOf(item);
    const key = dayKey(at, timeZone);
    const last = days.at(-1);
    if (last?.key === key) {
      days[days.length - 1] = { ...last, items: [...last.items, item] };
    } else {
      days.push({ key, label: listDay(at, now, timeZone), items: [item] });
    }
  }
  return days;
};
