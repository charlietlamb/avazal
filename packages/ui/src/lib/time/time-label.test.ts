import { describe, expect, test } from "bun:test";
import {
  ago,
  clock,
  clock12,
  clock24,
  dayKey,
  dayLabel,
  dayMonth,
  dayRange,
  daysBetween,
  fullDate,
  hourLabel,
  shortAge,
  shortDate,
  timeUntil,
  wallClock,
  weekday,
  weekdayClock,
  weekdayDate,
  weekdayName,
  weekStamp,
} from "@avazal/ui/lib/time/time-label";

const LONDON = "Europe/London";
const NEW_YORK = "America/New_York";
const NOW = new Date("2026-10-21T09:15:00.000Z");
const at = (iso: string) => new Date(iso);
const SPREAD = [
  "2026-10-21T08:58:00Z",
  "2026-10-21T13:40:00Z",
  "2026-10-20T15:12:00Z",
  "2026-10-17T09:20:00Z",
  "2026-10-13T09:20:00Z",
  "2026-10-23T09:20:00Z",
  "2026-11-05T09:20:00Z",
  "2025-12-12T09:15:00Z",
].map(at);
const minutesBefore = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000);
const minutesAfter = (minutes: number) =>
  new Date(NOW.getTime() + minutes * 60_000);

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

describe("named patterns", () => {
  test("read the short clock, weekday, day and month in the zone", () => {
    const moment = at("2026-10-20T15:12:00Z");
    expect([
      clock(moment, LONDON),
      weekday(moment, LONDON),
      weekdayName(moment, LONDON),
      dayMonth(moment, LONDON),
      weekdayDate(moment, LONDON),
      weekdayClock(moment, LONDON),
      fullDate(moment, LONDON),
      dayKey(moment, LONDON),
      shortDate("2025-12-12T09:15:00Z"),
    ]).toEqual([
      "4:12",
      "Tue",
      "Tuesday",
      "20 Oct",
      "Tue 20 Oct",
      "Tue 4:12 PM",
      "20 October 2026",
      "10/20/2026",
      "12 Dec 2025",
    ]);
  });
});

describe("dayLabel", () => {
  test("reads Today, Yesterday, then the long date, with the year only outside this year", () => {
    expect([
      dayLabel(at("2026-10-21T08:58:00.000Z"), NOW, LONDON),
      dayLabel(at("2026-10-20T15:12:00.000Z"), NOW, LONDON),
      dayLabel(at("2026-10-19T16:40:00.000Z"), NOW, LONDON),
      dayLabel(at("2026-10-22T08:00:00.000Z"), NOW, LONDON),
      dayLabel(at("2026-10-01T08:00:00.000Z"), NOW, LONDON),
      dayLabel(at("2026-10-02T08:00:00.000Z"), NOW, LONDON),
      dayLabel(at("2026-10-03T08:00:00.000Z"), NOW, LONDON),
      dayLabel(at("2025-12-12T09:15:00.000Z"), NOW, LONDON),
    ]).toEqual([
      "Today",
      "Yesterday",
      "Monday 19th October",
      "Tomorrow",
      "Thursday 1st October",
      "Friday 2nd October",
      "Saturday 3rd October",
      "Friday 12th December 2025",
    ]);
  });

  test("counts calendar days, not 24 hours, after the clocks go forward", () => {
    const beforeChange = at("2026-03-28T23:30:00.000Z");
    const afterChange = at("2026-03-29T23:30:00.000Z");
    expect([
      dayLabel(at("2026-03-29T12:00:00.000Z"), beforeChange, LONDON),
      dayLabel(at("2026-03-29T12:00:00.000Z"), afterChange, LONDON),
      dayLabel(at("2026-03-28T12:00:00.000Z"), afterChange, LONDON),
    ]).toEqual(["Tomorrow", "Yesterday", "Saturday 28th March"]);
  });
});

describe("weekStamp", () => {
  test("shows the clock today, the weekday this week, then the day and month", () => {
    expect(SPREAD.map((moment) => weekStamp(moment, NOW, LONDON))).toEqual([
      "9:58 AM",
      "2:40 PM",
      "Tue",
      "Sat",
      "13 Oct",
      "Fri",
      "Thu",
      "12 Dec",
    ]);
  });
});

describe("relative labels", () => {
  test("ago rounds to minutes, hours, then days", () => {
    expect(
      [0, 0.5, 5, 59, 61, 90, 23 * 60, 36 * 60, 49 * 60].map((minutes) =>
        ago(minutesBefore(minutes), NOW)
      )
    ).toEqual([
      "just now",
      "1 min ago",
      "5 min ago",
      "59 min ago",
      "1 hour ago",
      "2 hours ago",
      "23 hours ago",
      "2 days ago",
      "2 days ago",
    ]);
  });

  test("ago reads just now for future times", () => {
    expect(ago(minutesAfter(30), NOW)).toBe("just now");
  });

  test("timeUntil counts down later today and is null otherwise", () => {
    expect(
      [0, 0.5, 5, 59, 61, 90, 23 * 60, 36 * 60, -5].map((minutes) =>
        timeUntil(minutesAfter(minutes), NOW, LONDON)
      )
    ).toEqual([
      null,
      "In 1 min",
      "In 5 min",
      "In 59 min",
      "In 1 hour",
      "In 2 hours",
      null,
      null,
      null,
    ]);
  });

  test("shortAge abbreviates the strict distance", () => {
    expect(SPREAD.map((moment) => shortAge(moment, NOW))).toEqual([
      "17m",
      "4h",
      "18h",
      "4d",
      "8d",
      "2d",
      "15d",
      "10m",
    ]);
  });

  test("daysBetween counts whole days and never goes negative", () => {
    expect([
      daysBetween(at("2026-10-18T09:00:00Z"), NOW),
      daysBetween(at("2026-10-21T00:00:00Z"), NOW),
      daysBetween(at("2026-10-25T00:00:00Z"), NOW),
    ]).toEqual([3, 0, 0]);
  });
});

describe("dayRange", () => {
  test("names the days a range covers, sharing the month when it can", () => {
    expect([
      dayRange(at("2026-10-06T09:20:00Z"), at("2026-10-14T08:45:00Z"), LONDON),
      dayRange(at("2026-09-28T09:20:00Z"), at("2026-10-03T08:45:00Z"), LONDON),
      dayRange(at("2026-10-06T09:20:00Z"), at("2026-10-06T16:45:00Z"), LONDON),
    ]).toEqual([
      "6th – 14th October",
      "28th September – 3rd October",
      "6th October",
    ]);
  });
});

describe("wall clock labels", () => {
  test("wallClock reads a stored HH:mm on the 12-hour clock", () => {
    expect(["09:00", "16:00", "00:30"].map(wallClock)).toEqual([
      "9:00 AM",
      "4:00 PM",
      "12:30 AM",
    ]);
  });

  test("hourLabel names the hour", () => {
    expect([1, 12, 13].map(hourLabel)).toEqual(["1 AM", "12 PM", "1 PM"]);
  });
});
