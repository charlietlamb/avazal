import { type LocalDate, localDateKey } from "@avazal/schema/time/zoned-time";
import { useState } from "react";
import { firstOfMonth, stepDate } from "@/calendar/calendar-range";

interface Browse {
  readonly anchor: string;
  readonly month: LocalDate;
}

export interface MiniMonthState {
  readonly month: LocalDate;
  readonly step: (direction: 1 | -1) => void;
}

export const useMiniMonth = (date: LocalDate): MiniMonthState => {
  const anchor = localDateKey(date);
  const [browse, setBrowse] = useState<Browse | null>(null);
  const month = browse?.anchor === anchor ? browse.month : firstOfMonth(date);
  const step = (direction: 1 | -1) =>
    setBrowse({ anchor, month: stepDate("month", month, direction) });
  return { month, step };
};
