import { formatInZone } from "@avazal/contracts/time/format-date";

const DAY_SPAN = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;
const YEAR = /^(\d{4})$/;
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const MIN_MONTH_PREFIX = 3;

export interface DaySpan {
  readonly first: Date | null;
  readonly last: Date | null;
}

const pad = (value: number) => String(value).padStart(2, "0");

const dayKey = (at: Date) =>
  `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

const dayOf = (year: number, month: number, day: number) => {
  const at = new Date(year, month, day);
  return at.getMonth() === month ? at : null;
};

const fromKey = (key: string | undefined) => {
  const match = key === undefined ? null : ISO_DAY.exec(key);
  return match === null
    ? null
    : dayOf(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

const addDays = (at: Date, days: number) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate() + days);

export const isDaySpan = (value: string) => {
  const match = DAY_SPAN.exec(value);
  if (match === null) {
    return false;
  }
  const { first, last } = daySpan(value);
  return (
    (first !== null || last !== null) &&
    (match[1] === undefined) === (first === null) &&
    (match[2] === undefined) === (last === null)
  );
};

export const daySpan = (value: string): DaySpan => {
  const [first, last] = value.split("..");
  return { first: fromKey(first), last: fromKey(last) };
};

export const daySpanKey = ({ first, last }: DaySpan): `${string}..${string}` =>
  `${first === null ? "" : dayKey(first)}..${last === null ? "" : dayKey(last)}`;

export const daySpanRange = ({ first, last }: DaySpan) => ({
  ...(first === null ? {} : { after: first }),
  ...(last === null ? {} : { before: addDays(last, 1) }),
});

const monthIndex = (word: string) =>
  word.length < MIN_MONTH_PREFIX
    ? -1
    : MONTHS.findIndex((month) => month.startsWith(word));

const monthSpan = (year: number, month: number): DaySpan => ({
  first: new Date(year, month, 1),
  last: new Date(year, month + 1, 0),
});

const latestMonth = (month: number, now: Date) =>
  monthSpan(
    month > now.getMonth() ? now.getFullYear() - 1 : now.getFullYear(),
    month
  );

export const periodOf = (raw: string, now: Date): DaySpan | null => {
  const word = raw.toLowerCase();
  if (word === "today" || word === "yesterday") {
    const at = addDays(now, word === "today" ? 0 : -1);
    return { first: at, last: at };
  }
  const day = fromKey(word);
  if (day !== null) {
    return { first: day, last: day };
  }
  const month = ISO_MONTH.exec(word);
  if (month !== null) {
    const index = Number(month[2]) - 1;
    return index >= 0 && index < 12 ? monthSpan(Number(month[1]), index) : null;
  }
  const year = YEAR.exec(word);
  if (year !== null) {
    return {
      first: new Date(Number(year[1]), 0, 1),
      last: new Date(Number(year[1]), 11, 31),
    };
  }
  const named = monthIndex(word);
  return named === -1 ? null : latestMonth(named, now);
};

export type DateOperator = "on" | "during" | "after" | "before";

export const narrowSpan = (
  span: DaySpan,
  operator: DateOperator,
  period: DaySpan
): DaySpan => {
  const later = (a: Date | null, b: Date | null) =>
    a === null || (b !== null && b > a) ? b : a;
  const earlier = (a: Date | null, b: Date | null) =>
    a === null || (b !== null && b < a) ? b : a;
  switch (operator) {
    case "after":
      return {
        first: later(
          span.first,
          period.last === null ? null : addDays(period.last, 1)
        ),
        last: span.last,
      };
    case "before":
      return {
        first: span.first,
        last: earlier(
          span.last,
          period.first === null ? null : addDays(period.first, -1)
        ),
      };
    default:
      return {
        first: later(span.first, period.first),
        last: earlier(span.last, period.last),
      };
  }
};

const dayText = (at: Date, now: Date) =>
  formatInZone(
    at,
    at.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy"
  );

export const daySpanLabel = ({ first, last }: DaySpan, now: Date) => {
  if (first !== null && last !== null) {
    return dayKey(first) === dayKey(last)
      ? `On ${dayText(first, now)}`
      : `${dayText(first, now)} – ${dayText(last, now)}`;
  }
  if (first !== null) {
    return `Since ${dayText(first, now)}`;
  }
  return last === null ? "Any time" : `Until ${dayText(last, now)}`;
};
