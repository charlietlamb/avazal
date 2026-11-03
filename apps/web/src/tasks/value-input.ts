import { plainText } from "@avazal/schema/chat-rich-text";
import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldValue,
} from "@avazal/schema/tasks";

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
const DAY_MS = 86_400_000;

const pad = (value: number) => String(value).padStart(2, "0");

const isoOf = (year: number, month: number, day: number): string | null => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? `${year}-${pad(month)}-${pad(day)}`
    : null;
};

const monthNumber = (name: string) => {
  const index = MONTHS.findIndex(
    (month) => month.toLowerCase() === name.slice(0, 3).toLowerCase()
  );
  return index === -1 ? null : index + 1;
};

export const isoDay = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const shiftDay = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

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

const RELATIVE: readonly (readonly [number, string])[] = [
  [0, "Today"],
  [1, "Tomorrow"],
  [-1, "Yesterday"],
];

export const formatTaskDate = (iso: string, today: string) => {
  const relative = RELATIVE.find(([days]) => shiftDay(today, days) === iso);
  if (relative) {
    return relative[1];
  }
  const match = ISO_DATE.exec(iso);
  if (!match) {
    return iso;
  }
  const label = `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] ?? ""}`;
  return match[1] === today.slice(0, 4) ? label : `${label} ${match[1]}`;
};

export type InputKind = Extract<FieldKind, "Text" | "Date" | "Number" | "Link">;

export const valueInput = (value: FieldValue | undefined) => {
  switch (value?._tag) {
    case "Text":
      return plainText(value.rich);
    case "Number":
      return String(value.value);
    case "Date":
      return value.date;
    case "Link":
      return value.url;
    default:
      return "";
  }
};

const text = (value: string): FieldValue => ({
  _tag: "Text",
  rich: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
  },
});

export const parseValueInput = (
  kind: InputKind,
  raw: string,
  year: number
): FieldValue | null => {
  const input = raw.trim();
  if (input === "") {
    return EMPTY_VALUE;
  }
  switch (kind) {
    case "Text":
      return text(input);
    case "Link":
      return { _tag: "Link", url: input };
    case "Number": {
      const value = Number(input.replaceAll(",", ""));
      return Number.isFinite(value) ? { _tag: "Number", value } : null;
    }
    default: {
      const date = parseTaskDate(input, year);
      return date === null ? null : { _tag: "Date", date };
    }
  }
};

export const sameValue = (left: FieldValue | undefined, right: FieldValue) =>
  JSON.stringify(left ?? EMPTY_VALUE) === JSON.stringify(right);

const INPUT_KINDS: ReadonlySet<FieldKind> = new Set<InputKind>([
  "Text",
  "Number",
  "Date",
  "Link",
]);

export const isInputKind = (kind: FieldKind): kind is InputKind =>
  INPUT_KINDS.has(kind);
