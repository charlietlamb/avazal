import { clockTime } from "@/ledger/lib/format-time";

const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const monthDay = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
});

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const WEEK_DAYS = 6;

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const daysAgo = (iso: string) =>
  Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY);

const sinceToday = (iso: string) => {
  const elapsed = Math.max(0, Date.now() - new Date(iso).getTime());
  if (elapsed < MINUTE) {
    return "now";
  }
  return elapsed < HOUR
    ? `${Math.floor(elapsed / MINUTE)}m`
    : `${Math.floor(elapsed / HOUR)}h`;
};

export const listStamp = (iso: string): string => {
  const days = daysAgo(iso);
  if (days === 0) {
    return sinceToday(iso);
  }
  const date = new Date(iso);
  return days <= WEEK_DAYS ? weekday.format(date) : monthDay.format(date);
};

export const timelineStamp = (iso: string): string =>
  `${weekday.format(new Date(iso))} ${clockTime(iso)}`;

export const factStamp = (iso: string): string =>
  `${weekday.format(new Date(iso))} at ${clockTime(iso)}`;
