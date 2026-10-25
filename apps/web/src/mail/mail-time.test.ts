import { describe, expect, test } from "bun:test";
import {
  collapsedTime,
  dayLabel,
  expandedTime,
  foldRange,
  personTime,
  rowTime,
} from "@/mail/mail-time";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00.000Z");
const at = (iso: string) => new Date(iso);

describe("design times", () => {
  test("day labels read Today, Yesterday, then the long date, with the year only outside this year", () => {
    expect([
      dayLabel(at("2026-10-21T08:58:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-20T15:12:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-19T16:40:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-22T08:00:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-26T07:30:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-01T08:00:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-02T08:00:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-03T08:00:00.000Z"), NOW, ZONE),
      dayLabel(at("2026-10-13T08:00:00.000Z"), NOW, ZONE),
      dayLabel(at("2025-12-12T09:15:00.000Z"), NOW, ZONE),
      dayLabel(at("2025-08-14T14:30:00.000Z"), NOW, ZONE),
    ]).toEqual([
      "Today",
      "Yesterday",
      "Monday 19th October",
      "Tomorrow",
      "Monday 26th October",
      "Thursday 1st October",
      "Friday 2nd October",
      "Saturday 3rd October",
      "Tuesday 13th October",
      "Friday 12th December 2025",
      "Thursday 14th August 2025",
    ]);
  });

  test("row times drop the period today and keep it on older days", () => {
    expect([
      rowTime(at("2026-10-21T08:58:00.000Z"), NOW, ZONE),
      rowTime(at("2026-10-20T15:12:00.000Z"), NOW, ZONE),
    ]).toEqual(["9:58", "4:12 PM"]);
  });

  test("people show the clock today, the weekday this week, then the date", () => {
    expect([
      personTime(at("2026-10-21T08:58:00.000Z"), NOW, ZONE),
      personTime(at("2026-10-20T15:12:00.000Z"), NOW, ZONE),
      personTime(at("2026-10-17T09:20:00.000Z"), NOW, ZONE),
      personTime(at("2026-10-13T09:20:00.000Z"), NOW, ZONE),
    ]).toEqual(["9:58", "Tue", "Sat", "Oct 13"]);
  });

  test("messages show the long date collapsed and the time expanded", () => {
    expect([
      collapsedTime(at("2026-10-12T08:40:00.000Z"), NOW, ZONE),
      collapsedTime(at("2026-10-21T08:58:00.000Z"), NOW, ZONE),
      expandedTime(at("2026-10-16T13:30:00.000Z"), NOW, ZONE),
      expandedTime(at("2026-10-20T17:02:00.000Z"), NOW, ZONE),
      expandedTime(at("2026-10-21T08:58:00.000Z"), NOW, ZONE),
    ]).toEqual([
      "Monday 12th October",
      "9:58 AM",
      "Friday 16th October, 2:30 PM",
      "Yesterday, 6:02 PM",
      "9:58 AM",
    ]);
  });
});

describe("foldRange", () => {
  test("names the days a fold covers, sharing the month when it can", () => {
    expect([
      foldRange(
        at("2026-10-06T09:20:00.000Z"),
        at("2026-10-14T08:45:00.000Z"),
        ZONE
      ),
      foldRange(
        at("2026-09-28T09:20:00.000Z"),
        at("2026-10-03T08:45:00.000Z"),
        ZONE
      ),
      foldRange(
        at("2026-10-06T09:20:00.000Z"),
        at("2026-10-06T16:45:00.000Z"),
        ZONE
      ),
    ]).toEqual([
      "6th – 14th October",
      "28th September – 3rd October",
      "6th October",
    ]);
  });
});

describe("day labels across a short night", () => {
  test("count calendar days, not 24 hours, after the clocks go forward", () => {
    const beforeChange = at("2026-03-28T23:30:00.000Z");
    const afterChange = at("2026-03-29T23:30:00.000Z");
    expect([
      dayLabel(at("2026-03-29T12:00:00.000Z"), beforeChange, ZONE),
      dayLabel(at("2026-03-29T12:00:00.000Z"), afterChange, ZONE),
      dayLabel(at("2026-03-28T12:00:00.000Z"), afterChange, ZONE),
      expandedTime(at("2026-03-28T12:00:00.000Z"), afterChange, ZONE),
    ]).toEqual([
      "Tomorrow",
      "Yesterday",
      "Saturday 28th March",
      "Saturday 28th March, 12:00 PM",
    ]);
  });
});
