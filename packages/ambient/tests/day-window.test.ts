import { describe, expect, test } from "bun:test";
import { dayWindow } from "../src/domain/triggers/day-window";

describe("dayWindow", () => {
  test("runs from the owner's local midnight to the next one", () => {
    expect(
      dayWindow(new Date("2026-11-22T03:00:00Z"), "America/New_York")
    ).toEqual({
      since: new Date("2026-11-21T05:00:00Z"),
      until: new Date("2026-11-22T05:00:00Z"),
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
