import type { TimeRange } from "@/ledger/api/contract/pending-operations";

export const DEFAULT_RANGE: TimeRange = "week";

const RANGE_DAYS: Readonly<Record<TimeRange, number>> = {
  today: 0,
  week: 6,
  month: 29,
};

export const rangeStart = (range: TimeRange) => {
  const now = new Date();
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - RANGE_DAYS[range]
  ).toISOString();
};
