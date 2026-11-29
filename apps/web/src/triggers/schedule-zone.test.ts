import { describe, expect, test } from "bun:test";
import { nextSlotLabels, scheduleZone } from "@/triggers/schedule-zone";

const AFTER = new Date("2026-11-28T12:00:00Z");

const FRIDAYS_AT_FOUR = {
  at: "16:00",
  days: ["friday"],
  reads: [],
} as const;

describe("scheduleZone", () => {
  test("a new rule shows the viewer's zone", () => {
    expect(scheduleZone(null, "u_me", "Europe/London")).toBe("Europe/London");
  });

  test("the viewer's own rule shows their zone", () => {
    expect(scheduleZone("u_me", "u_me", "Europe/London")).toBe("Europe/London");
  });

  test("a teammate's rule shows no zone rather than a guess", () => {
    expect(scheduleZone("u_teammate", "u_me", "Europe/London")).toBeNull();
  });

  test("an unknown viewer never claims someone else's rule", () => {
    expect(scheduleZone("u_teammate", null, "Europe/London")).toBeNull();
  });
});

describe("nextSlotLabels", () => {
  test("Fridays at 16:00 in London list the next three Fridays", () => {
    expect(nextSlotLabels(FRIDAYS_AT_FOUR, "Europe/London", AFTER)).toEqual([
      "Fri 4 Dec, 16:00",
      "Fri 11 Dec, 16:00",
      "Fri 18 Dec, 16:00",
    ]);
  });

  test("labels read in the schedule's zone, not UTC", () => {
    expect(nextSlotLabels(FRIDAYS_AT_FOUR, "America/New_York", AFTER)[0]).toBe(
      "Fri 4 Dec, 16:00"
    );
  });

  test("weekdays skip the weekend", () => {
    expect(
      nextSlotLabels(
        {
          at: "09:00",
          days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
          reads: [],
        },
        "UTC",
        AFTER
      )
    ).toEqual(["Mon 30 Nov, 09:00", "Tue 1 Dec, 09:00", "Wed 2 Dec, 09:00"]);
  });

  test("no days means no slots, never every day", () => {
    expect(
      nextSlotLabels({ at: "09:00", days: [], reads: [] }, "UTC", AFTER)
    ).toEqual([]);
  });

  test("an unknown zone shows no slots", () => {
    expect(nextSlotLabels(FRIDAYS_AT_FOUR, "Mars/Olympus", AFTER)).toEqual([]);
  });
});
