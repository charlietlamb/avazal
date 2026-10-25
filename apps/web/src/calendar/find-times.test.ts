import { describe, expect, test } from "bun:test";
import {
  parseAttendees,
  searchWindow,
  slotLabel,
  slotRequest,
} from "@/calendar/find-times";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SLOT_LABEL = /^Mon 26 Oct, 14:30\s–\s15:00$/u;

describe("parseAttendees", () => {
  test("splits, lowercases and dedupes emails", () => {
    expect(parseAttendees("Ana@x.com, bo@y.com;ana@x.com  nope")).toEqual([
      "ana@x.com",
      "bo@y.com",
    ]);
  });

  test("returns nothing for blank text", () => {
    expect(parseAttendees("   ")).toEqual([]);
  });
});

describe("searchWindow", () => {
  const from = new Date("2026-10-19T00:00:00Z");

  test("starts from now when the range began earlier", () => {
    const now = new Date("2026-10-21T09:00:00Z");
    const actual = searchWindow(
      { from, to: new Date(from.getTime() + 7 * DAY_MS), timeZone: "UTC" },
      now
    );
    expect(actual?.start).toBe(now.getTime());
  });

  test("caps the window at 31 days", () => {
    const actual = searchWindow(
      { from, to: new Date(from.getTime() + 42 * DAY_MS), timeZone: "UTC" },
      new Date("2026-10-01T00:00:00Z")
    );
    expect(actual).toEqual({
      start: from.getTime(),
      end: from.getTime() + 31 * DAY_MS,
    });
  });

  test("is null when the range is in the past", () => {
    const actual = searchWindow(
      { from, to: new Date(from.getTime() + DAY_MS), timeZone: "UTC" },
      new Date("2026-11-01T00:00:00Z")
    );
    expect(actual).toBeNull();
  });
});

describe("slotRequest", () => {
  test("parses duration and attendees", () => {
    const window = { start: 0, end: DAY_MS };
    expect(
      slotRequest({ attendees: "a@x.com", durationMinutes: "45" }, window)
    ).toEqual({
      window,
      durationMinutes: 45,
      excludedDays: [],
      attendees: ["a@x.com"],
      allowFocus: false,
    });
  });
});

describe("slotLabel", () => {
  test("formats day and time range in the zone", () => {
    const start = new Date("2026-10-26T14:30:00Z").getTime();
    expect(slotLabel({ start, end: start + HOUR_MS / 2 }, "UTC")).toMatch(
      SLOT_LABEL
    );
  });

  test("names the day once when a slot ends after midnight", () => {
    const start = new Date("2026-03-19T23:45:00Z").getTime();
    expect(
      slotLabel({ start, end: start + HOUR_MS / 2 }, "Europe/London")
    ).toBe("Thu 19 Mar, 23:45 – 00:15");
  });
});
