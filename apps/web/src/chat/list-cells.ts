import type {
  ListCell,
  ListColumn,
  ListOption,
} from "@avazal/schema/chat-lists";

export type CellEditor = "text" | "date" | "number" | "checkbox" | "select";

const EDITORS: Partial<Record<ListColumn["kind"], CellEditor>> = {
  text: "text",
  date: "date",
  number: "number",
  checkbox: "checkbox",
  select: "select",
};

export const editorFor = (column: ListColumn): CellEditor | null =>
  column.editable ? (EDITORS[column.kind] ?? null) : null;

const MONTHS: readonly string[] = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

const MONTH_LABELS = MONTHS.map(
  (month) => `${month.charAt(0).toUpperCase()}${month.slice(1)}`
);

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MONTH = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/i;
const MONTH_DAY = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i;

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
  const short = name.slice(0, 3).toLowerCase();
  const index = MONTHS.indexOf(short);
  return index === -1 ? null : index + 1;
};

export const parseListDate = (raw: string, year: number): string | null => {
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

export const formatListDate = (iso: string) => {
  const match = ISO_DATE.exec(iso);
  if (!match) {
    return iso;
  }
  return `${Number(match[3])} ${MONTH_LABELS[Number(match[2]) - 1] ?? ""}`;
};

export const yearOf = (cell: ListCell | undefined, fallback: number) => {
  const match = cell?._tag === "Date" ? ISO_DATE.exec(cell.date) : null;
  return match ? Number(match[1]) : fallback;
};

export const cellInput = (cell: ListCell | undefined) => {
  switch (cell?._tag) {
    case "Text":
      return cell.text;
    case "Number":
      return String(cell.value);
    case "Date":
      return formatListDate(cell.date);
    default:
      return "";
  }
};

const EMPTY: ListCell = { _tag: "Empty" };

export const parseCellInput = (
  editor: "text" | "date" | "number",
  raw: string,
  year: number
): ListCell | null => {
  const text = raw.trim();
  if (text === "") {
    return EMPTY;
  }
  switch (editor) {
    case "text":
      return { _tag: "Text", text };
    case "number": {
      const value = Number(text.replaceAll(",", ""));
      return Number.isFinite(value) ? { _tag: "Number", value } : null;
    }
    default: {
      const date = parseListDate(text, year);
      return date === null ? null : { _tag: "Date", date };
    }
  }
};

export const sameCell = (left: ListCell | undefined, right: ListCell) =>
  JSON.stringify(left ?? EMPTY) === JSON.stringify(right);

export const selectedOptions = (
  column: ListColumn,
  cell: ListCell | undefined
): readonly ListOption[] =>
  cell?._tag === "Select"
    ? column.options.filter((option) => cell.optionIds.includes(option.id))
    : [];
