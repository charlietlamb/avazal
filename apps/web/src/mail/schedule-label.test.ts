import { describe, expect, test } from "bun:test";
import { zonedInstant } from "@avazal/schema/zoned-time";
import { presetTime, scheduledFor, sendsAt } from "@/mail/schedule-label";

const NOW = new Date("2026-10-19T10:00:00Z");

describe("schedule labels", () => {
  test("scheduledFor names today, tomorrow, or the date in the user's zone", () => {
    expect(
      [
        "2026-10-19T17:00:00Z",
        "2026-10-20T07:00:00Z",
        "2026-10-26T08:00:00Z",
      ].map((at) => scheduledFor(new Date(at), NOW, "Europe/London"))
    ).toEqual([
      "today at 6:00 PM",
      "tomorrow at 8:00 AM",
      "Mon, Oct 26 at 8:00 AM",
    ]);
  });

  test("presetTime shows the clock today and the weekday otherwise", () => {
    expect([
      presetTime(new Date("2026-10-19T22:00:00Z"), NOW, "America/New_York"),
      presetTime(new Date("2026-10-20T12:00:00Z"), NOW, "America/New_York"),
    ]).toEqual(["6:00 PM", "Tue 8:00 AM"]);
  });

  test("sendsAt carries the zone abbreviation for that instant", () => {
    expect([
      sendsAt(new Date("2026-10-31T12:00:00Z"), "America/New_York"),
      sendsAt(new Date("2026-11-02T13:00:00Z"), "America/New_York"),
      sendsAt(new Date("2026-10-26T08:00:00Z"), "Europe/London"),
    ]).toEqual([
      "Sends Sat, Oct 31 at 8:00 AM EDT",
      "Sends Mon, Nov 2 at 8:00 AM EST",
      "Sends Mon, Oct 26 at 8:00 AM GMT",
    ]);
  });
});

describe("zonedInstant", () => {
  test("a wall time skipped by spring forward lands an hour later", () => {
    expect(
      zonedInstant(
        { year: 2026, month: 3, day: 29, hour: 1, minute: 30 },
        "Europe/London"
      ).toISOString()
    ).toBe("2026-03-29T01:30:00.000Z");
  });

  test("a wall time repeated by fall back resolves to its first occurrence", () => {
    const halfPastOne = { year: 2026, hour: 1, minute: 30 };
    expect([
      zonedInstant(
        { ...halfPastOne, month: 11, day: 1 },
        "America/New_York"
      ).toISOString(),
      zonedInstant(
        { ...halfPastOne, month: 10, day: 25 },
        "Europe/London"
      ).toISOString(),
    ]).toEqual(["2026-11-01T05:30:00.000Z", "2026-10-25T00:30:00.000Z"]);
  });
});
