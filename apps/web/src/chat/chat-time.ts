import { clock12, formatIn, sameDayIn } from "@avazal/ui/lib/format-date";
import { dayLabel, dayLabelKey } from "@/mail/mail-time";

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;
const WEEK_DAYS = 6;

export const chatClock = (at: Date, timeZone?: string) => clock12(at, timeZone);

export const gutterClock = (at: Date, timeZone?: string) =>
  formatIn(at, "h:mm", timeZone);

export const chatDay = (at: Date, now: Date, timeZone?: string) =>
  dayLabel(at, now, timeZone);

export const chatDayKey = (at: Date, timeZone?: string) =>
  dayLabelKey(at, timeZone);

const DAY_MS = DAY_HOURS * HOUR_MINUTES * MINUTE_MS;

const listDay = (at: Date, now: Date, timeZone?: string) => {
  const near =
    sameDayIn(at, now, timeZone) ||
    sameDayIn(at, new Date(now.getTime() - DAY_MS), timeZone);
  return near || now.getTime() - at.getTime() >= WEEK_DAYS * DAY_MS
    ? chatDay(at, now, timeZone)
    : formatIn(at, "EEEE", timeZone);
};

export const sidebarTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDayIn(at, now, timeZone)) {
    return chatClock(at, timeZone);
  }
  return now.getTime() - at.getTime() < WEEK_DAYS * DAY_MS
    ? formatIn(at, "EEE", timeZone)
    : formatIn(at, "d MMM", timeZone);
};

export const stampTime = (at: Date, now: Date, timeZone?: string) => {
  if (sameDayIn(at, now, timeZone)) {
    return chatClock(at, timeZone);
  }
  return `${chatDay(at, now, timeZone)} ${chatClock(at, timeZone)}`;
};

export const replyStamp = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? `today at ${chatClock(at, timeZone)}`
    : `${chatDay(at, now, timeZone)} at ${chatClock(at, timeZone)}`;

export const activityTime = (at: Date, now: Date, timeZone?: string) =>
  sameDayIn(at, now, timeZone)
    ? chatClock(at, timeZone)
    : formatIn(at, "EEE", timeZone);

export const agoLabel = (at: Date, now: Date) => {
  const minutes = Math.max(
    0,
    Math.round((now.getTime() - at.getTime()) / MINUTE_MS)
  );
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < HOUR_MINUTES) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / HOUR_MINUTES);
  if (hours < DAY_HOURS) {
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const days = Math.round(hours / DAY_HOURS);
  return days === 1 ? "1 day ago" : `${days} days ago`;
};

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
    const key = chatDayKey(at, timeZone);
    const last = days.at(-1);
    if (last?.key === key) {
      days[days.length - 1] = { ...last, items: [...last.items, item] };
    } else {
      days.push({ key, label: listDay(at, now, timeZone), items: [item] });
    }
  }
  return days;
};
