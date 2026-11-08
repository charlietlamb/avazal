import { describe, expect, test } from "bun:test";
import {
  dayOffset,
  formatIn,
  nearDay,
  sameDayIn,
  sameMonthIn,
  sameYearIn,
} from "@avazal/ui/lib/time/format-date";
import { tz } from "@date-fns/tz";
import { format } from "date-fns";

const LONDON = "Europe/London";
const NEW_YORK = "America/New_York";
const at = (iso: string) => new Date(iso);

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

describe("formatIn matches date-fns format in a zone", () => {
  const patterns = [
    "EEE",
    "EEEE",
    "EEE d MMM",
    "EEE, MMM d",
    "EEE h:mm a",
    "EEEE d MMMM yyyy",
    "EEEE do MMMM yyyy",
    "HH:mm",
    "h:mm",
    "h:mm a",
    "h:mmaaa",
    "haaa",
    "d MMM",
    "d MMM yyyy",
    "d MMMM yyyy",
    "do MMMM",
    "mm",
  ];
  const zones = [undefined, "UTC", LONDON, NEW_YORK, "Asia/Kolkata"];
  const instants = [
    at("2026-03-29T00:59:00Z"),
    at("2026-03-29T01:00:00Z"),
    at("2026-10-25T01:30:00Z"),
    at("2027-01-01T03:00:00Z"),
    Date.UTC(2026, 10, 5, 23, 45),
  ];
  test("for every pattern, zone and instant the app formats", () => {
    for (const pattern of patterns) {
      for (const zone of zones) {
        for (const instant of instants) {
          expect(formatIn(instant, pattern, zone)).toBe(
            format(instant, pattern, {
              in: zone === undefined ? undefined : tz(zone),
            })
          );
        }
      }
    }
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
