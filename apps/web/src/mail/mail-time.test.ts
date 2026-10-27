import { describe, expect, test } from "bun:test";
import {
  collapsedTime,
  expandedTime,
  listTime,
  messageTime,
  personTime,
  rowTime,
  typicalReply,
} from "@/mail/mail-time";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00.000Z");
const at = (iso: string) => new Date(iso);

describe("design times", () => {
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

describe("expanded times across a short night", () => {
  test("count calendar days, not 24 hours, after the clocks go forward", () => {
    const afterChange = at("2026-03-29T23:30:00.000Z");
    expect([
      expandedTime(at("2026-03-29T12:00:00.000Z"), afterChange, ZONE),
      expandedTime(at("2026-03-28T12:00:00.000Z"), afterChange, ZONE),
    ]).toEqual(["Yesterday, 1:00 PM", "Saturday 28th March, 12:00 PM"]);
  });
});

describe("list times", () => {
  const spread = [
    "2026-10-21T13:40:00Z",
    "2026-10-20T15:12:00Z",
    "2025-12-12T09:15:00Z",
  ].map(at);

  test("listTime shows the short clock today and the month and day otherwise", () => {
    expect(spread.map((moment) => listTime(moment, NOW, ZONE))).toEqual([
      "2:40",
      "Oct 20",
      "Dec 12",
    ]);
  });

  test("messageTime prefixes Today on the clock", () => {
    expect(spread.map((moment) => messageTime(moment, NOW, ZONE))).toEqual([
      "Today 2:40",
      "Oct 20",
      "Dec 12",
    ]);
  });

  test("typicalReply rounds to hours, then days", () => {
    expect([null, 0.5, 1.2, 3, 30, 72].map(typicalReply)).toEqual([
      null,
      "usually replies within an hour",
      "usually replies within 1 hour",
      "usually replies within 3 hours",
      "usually replies within a day",
      "usually replies within 3 days",
    ]);
  });
});
