import { localDateKey } from "@avazal/schema/time/zoned-time";
import { localDateFromKey } from "@/calendar/layout/calendar-layout";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MONTH = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/i;
const MONTH_DAY = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i;

const isoOf = (year: number, month: number, day: number): string | null => {
  const key = localDateKey({ year, month, day });
  return localDateFromKey(key) === undefined ? null : key;
};

const monthNumber = (name: string) => {
  const index = MONTHS.findIndex(
    (month) => month.toLowerCase() === name.slice(0, 3).toLowerCase()
  );
  return index === -1 ? null : index + 1;
};

export const parseTaskDate = (raw: string, year: number): string | null => {
  const text = raw.trim();
  const iso = ISO_DATE.exec(text);
  if (iso) {
    return isoOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  const dayMonth = DAY_MONTH.exec(text);
  const monthDay = MONTH_DAY.exec(text);
  const parts = dayMonth
    ? { day: dayMonth[1], month: dayMonth[2], year: dayMonth[3] }
    : monthDay && { day: monthDay[2], month: monthDay[1], year: monthDay[3] };
  if (!(parts?.day && parts.month)) {
    return null;
  }
  const month = monthNumber(parts.month);
  return month === null
    ? null
    : isoOf(Number(parts.year ?? year), month, Number(parts.day));
};

export const formatTaskDate = (iso: string, today: string) => {
  if (iso === today) {
    return "Today";
  }
  const match = ISO_DATE.exec(iso);
  if (!match) {
    return iso;
  }
  const label = `${MONTHS[Number(match[2]) - 1] ?? ""} ${Number(match[3])}`;
  return match[1] === today.slice(0, 4) ? label : `${label}, ${match[1]}`;
};

export const dayOf = (iso: string): Date => {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
};

export const isoDayOf = (date: Date) =>
  localDateKey({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });

export const shiftDay = (iso: string, days: number) => {
  const date = dayOf(iso);
  date.setDate(date.getDate() + days);
  return isoDayOf(date);
};
