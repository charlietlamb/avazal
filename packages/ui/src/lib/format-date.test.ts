import { describe, expect, test } from "bun:test";
import {
  clock12,
  clock24,
  dayOffset,
  formatIn,
  nearDay,
  sameDayIn,
  sameMonthIn,
  sameYearIn,
} from "@avazal/ui/lib/format-date";

const LONDON = "Europe/London";
const NEW_YORK = "America/New_York";
const at = (iso: string) => new Date(iso);

describe("clocks", () => {
  test("read the wall clock either side of the London spring change", () => {
    expect([
      clock24(at("2026-03-29T00:59:00Z"), LONDON),
      clock24(at("2026-03-29T01:00:00Z"), LONDON),
      clock12(at("2026-03-29T00:59:00Z"), LONDON),
      clock12(at("2026-03-29T01:00:00Z"), LONDON),
    ]).toEqual(["00:59", "02:00", "12:59 AM", "2:00 AM"]);
  });

  test("repeat the hour across the London autumn change", () => {
    expect([
      clock24(at("2026-10-25T00:30:00Z"), LONDON),
      clock24(at("2026-10-25T01:30:00Z"), LONDON),
    ]).toEqual(["01:30", "01:30"]);
  });

  test("follow New York across its own changes", () => {
    expect([
      clock12(at("2026-03-08T06:59:00Z"), NEW_YORK),
      clock12(at("2026-03-08T07:00:00Z"), NEW_YORK),
      clock12(at("2026-11-01T05:30:00Z"), NEW_YORK),
      clock12(at("2026-11-01T06:30:00Z"), NEW_YORK),
    ]).toEqual(["1:59 AM", "3:00 AM", "1:30 AM", "1:30 AM"]);
  });

  test("show midnight and noon", () => {
    expect([
      clock24(at("2026-06-01T23:00:00Z"), LONDON),
      clock12(at("2026-06-01T23:00:00Z"), LONDON),
      clock12(at("2026-06-01T11:00:00Z"), LONDON),
    ]).toEqual(["00:00", "12:00 AM", "12:00 PM"]);
  });
});

describe("formatIn", () => {
  test("puts one instant in different years by zone", () => {
    const newYear = at("2027-01-01T03:00:00Z");
    expect([
      formatIn(newYear, "EEEE do MMMM yyyy", LONDON),
      formatIn(newYear, "EEEE do MMMM yyyy", NEW_YORK),
      formatIn(newYear, "EEE d MMM", "Asia/Kolkata"),
    ]).toEqual([
      "Friday 1st January 2027",
      "Thursday 31st December 2026",
      "Fri 1 Jan",
    ]);
  });
});

describe("calendar comparisons", () => {
  test("compare days on the viewer's wall clock", () => {
    const late = at("2026-10-21T23:30:00Z");
    const early = at("2026-10-22T00:30:00Z");
    expect([
      sameDayIn(late, early, LONDON),
      sameDayIn(late, early, "UTC"),
      sameDayIn(late, early, NEW_YORK),
    ]).toEqual([true, false, true]);
  });

  test("compare months and years across the year boundary", () => {
    const lastMinute = at("2027-01-01T04:59:00Z");
    const firstMinute = at("2027-01-01T05:00:00Z");
    expect([
      sameMonthIn(lastMinute, firstMinute, NEW_YORK),
      sameYearIn(lastMinute, firstMinute, NEW_YORK),
      sameYearIn(lastMinute, firstMinute, LONDON),
    ]).toEqual([false, false, true]);
  });

  test("count calendar days across the DST changes", () => {
    expect([
      dayOffset(at("2026-03-28T12:00:00Z"), at("2026-03-29T23:30:00Z"), LONDON),
      dayOffset(at("2026-03-29T12:00:00Z"), at("2026-03-28T23:30:00Z"), LONDON),
      dayOffset(at("2026-10-24T12:00:00Z"), at("2026-10-25T23:30:00Z"), LONDON),
      dayOffset(
        at("2026-11-02T05:30:00Z"),
        at("2026-11-01T04:30:00Z"),
        NEW_YORK
      ),
    ]).toEqual([-2, 1, -1, 1]);
  });
});

describe("nearDay", () => {
  test("names yesterday, today and tomorrow, and nothing further", () => {
    const now = at("2026-10-21T09:15:00Z");
    expect([
      nearDay(at("2026-10-20T08:00:00Z"), now, LONDON),
      nearDay(at("2026-10-21T22:59:00Z"), now, LONDON),
      nearDay(at("2026-10-21T23:00:00Z"), now, LONDON),
      nearDay(at("2026-10-23T08:00:00Z"), now, LONDON),
    ]).toEqual(["Yesterday", "Today", "Tomorrow", null]);
  });

  test("counts whole days when the night was an hour short", () => {
    const afterMidnight = at("2026-03-29T23:30:00Z");
    expect([
      nearDay(at("2026-03-29T12:00:00Z"), afterMidnight, LONDON),
      nearDay(at("2026-03-28T12:00:00Z"), afterMidnight, LONDON),
    ]).toEqual(["Yesterday", null]);
  });

  test("names the new year from the old one", () => {
    expect(
      nearDay(at("2027-01-01T00:30:00Z"), at("2026-12-31T23:30:00Z"), "UTC")
    ).toBe("Tomorrow");
  });
});
