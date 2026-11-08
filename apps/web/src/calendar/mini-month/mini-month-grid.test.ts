import { describe, expect, test } from "bun:test";
import { localDateKey, parseLocalDate } from "@avazal/schema/time/zoned-time";
import { firstOfMonth, stepDate } from "@/calendar/calendar-range";
import {
  isCurrentWeek,
  miniDayTone,
  miniMonthWeeks,
} from "@/calendar/mini-month/mini-month-grid";

const date = parseLocalDate;
const october = date("2026-10-01");

describe("miniMonthWeeks", () => {
  test("has six Monday-first weeks covering October 2026", () => {
    const weeks = miniMonthWeeks(october);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(localDateKey(weeks[0]?.[0] ?? october)).toBe("2026-09-28");
    expect(localDateKey(weeks[5]?.[6] ?? october)).toBe("2026-11-08");
  });
});

describe("firstOfMonth and stepDate by month", () => {
  test("anchor to the first of the month and cross years", () => {
    expect(localDateKey(firstOfMonth(date("2026-10-24")))).toBe("2026-10-01");
    expect(localDateKey(stepDate("month", date("2026-12-01"), 1))).toBe(
      "2027-01-01"
    );
    expect(localDateKey(stepDate("month", date("2026-01-01"), -1))).toBe(
      "2025-12-01"
    );
  });
});

describe("isCurrentWeek", () => {
  const week = miniMonthWeeks(october)[3] ?? [];
  test("highlights the week holding the date in week view only", () => {
    expect(isCurrentWeek(week, "week", date("2026-10-21"))).toBe(true);
    expect(isCurrentWeek(week, "week", date("2026-10-26"))).toBe(false);
    expect(isCurrentWeek(week, "day", date("2026-10-21"))).toBe(false);
    expect(isCurrentWeek(week, "month", date("2026-10-21"))).toBe(false);
  });
});

describe("miniDayTone", () => {
  const today = date("2026-10-24");
  test.each([
    ["2026-10-24", false, "today"],
    ["2026-10-24", true, "today"],
    ["2026-10-21", true, "current"],
    ["2026-10-12", false, "inside"],
    ["2026-09-28", false, "outside"],
    ["2026-11-02", false, "outside"],
  ] as const)("%s (current %p) is %s", (key, current, tone) => {
    expect(
      miniDayTone({ current, day: date(key), month: october, today })
    ).toBe(tone);
  });
});
