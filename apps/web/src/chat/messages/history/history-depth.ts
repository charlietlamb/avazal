import { ALL_HISTORY, type HistoryDays } from "@avazal/schema/chat/chat";

export const HISTORY_OPTIONS: readonly {
  readonly days: HistoryDays;
  readonly label: string;
}[] = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
  { days: ALL_HISTORY, label: "All" },
];

const DAY_MS = 86_400_000;

export const historyStart = (days: number, now: number) =>
  new Date(now - days * DAY_MS);

const SPAN_LABEL: Readonly<Record<string, string>> = {
  "30": "the last 30 days",
  "90": "the last 90 days",
  "365": "the last year",
  all: "all history",
};

export const historySpan = (days: HistoryDays) =>
  SPAN_LABEL[String(days)] ?? `the last ${days} days`;

export const historyLabel = (days: HistoryDays) =>
  HISTORY_OPTIONS.find((option) => option.days === days)?.label ??
  `${days} days`;
