import { dayOffset, formatIn, nearDay } from "@avazal/ui/lib/format-date";
import { agoLabel, chatClock, chatDay } from "@/chat/chat-time";

const WEEK_DAYS = 7;

const dayPart = (at: Date, now: Date, timeZone: string) => {
  const near = nearDay(at, now, timeZone);
  if (near !== null) {
    return near;
  }
  return Math.abs(dayOffset(at, now, timeZone)) < WEEK_DAYS
    ? formatIn(at, "EEE", timeZone)
    : formatIn(at, "d MMM", timeZone);
};

export const dayClock = (at: Date, now: Date, timeZone: string) =>
  `${dayPart(at, now, timeZone)} ${chatClock(at, timeZone)}`;

export const draftAge = (at: Date, now: Date, timeZone: string) =>
  dayOffset(at, now, timeZone) === 0
    ? agoLabel(at, now)
    : chatDay(at, now, timeZone);
