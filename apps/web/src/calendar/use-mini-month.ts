import { type LocalDate, localDateKey } from "@avazal/schema/zoned-time";
import { useState } from "react";
import { monthOf, shiftMonth } from "@/calendar/mini-month-grid";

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
  const month = browse?.anchor === anchor ? browse.month : monthOf(date);
  const step = (direction: 1 | -1) =>
    setBrowse({ anchor, month: shiftMonth(month, direction) });
  return { month, step };
};
