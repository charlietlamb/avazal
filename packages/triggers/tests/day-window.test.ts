import { describe, expect, test } from "bun:test";
import { dayWindow } from "../src/schedules/day-window";

describe("dayWindow", () => {
  test("runs from the owner's local midnight to the next one", () => {
    expect(
      dayWindow(new Date("2026-11-22T03:00:00Z"), "America/New_York")
    ).toEqual({
      since: new Date("2026-11-21T05:00:00Z"),
      until: new Date("2026-11-22T05:00:00Z"),
    });
  });

  test("ends at the next midnight when clocks jump at midnight", () => {
    expect(
      dayWindow(new Date("2026-03-29T12:00:00Z"), "Asia/Beirut")
    ).toEqual({
      since: new Date("2026-03-28T22:00:00Z"),
      until: new Date("2026-03-29T21:00:00Z"),
    });
  });

  test("spans 25 hours on the day clocks fall back", () => {
    expect(
      dayWindow(new Date("2026-11-01T12:00:00Z"), "America/New_York")
    ).toEqual({
      since: new Date("2026-11-01T04:00:00Z"),
      until: new Date("2026-11-02T05:00:00Z"),
    });
  });

  test("falls back to UTC with no or an unknown time zone", () => {
    const utc = {
      since: new Date("2026-11-22T00:00:00Z"),
      until: new Date("2026-11-23T00:00:00Z"),
    };
    expect(dayWindow(new Date("2026-11-22T15:00:00Z"), null)).toEqual(utc);
    expect(dayWindow(new Date("2026-11-22T15:00:00Z"), "Mars/Base")).toEqual(
      utc
    );
  });
});
