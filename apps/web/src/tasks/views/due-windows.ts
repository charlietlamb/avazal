import type { FieldValue } from "@avazal/schema/tasks/tasks";

export const DUE_WINDOWS = "@due";

export type DueWindow = "overdue" | "week" | "later";

export const DUE_WINDOW_LABELS: Readonly<Record<DueWindow, string>> = {
  overdue: "Overdue",
  week: "This week",
  later: "Later",
};

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

const sundayAfter = (today: string) => {
  const day = new Date(`${today}T00:00:00Z`);
  const left = (WEEK_DAYS - day.getUTCDay()) % WEEK_DAYS;
  return new Date(day.getTime() + left * DAY_MS).toISOString().slice(0, 10);
};

export const dueWindowOf = (
  value: FieldValue | undefined,
  today: string
): DueWindow => {
  if (value?._tag !== "Date") {
    return "later";
  }
  if (value.date < today) {
    return "overdue";
  }
  return value.date <= sundayAfter(today) ? "week" : "later";
};
