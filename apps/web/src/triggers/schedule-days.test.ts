import { describe, expect, test } from "bun:test";
import {
  clockLabel,
  clockTimes,
  daysLabel,
  toggleDay,
  WEEK,
} from "@/triggers/schedule-days";

describe("daysLabel", () => {
  test.each([
    [["monday", "tuesday", "wednesday", "thursday", "friday"], "Weekdays"],
    [["saturday", "sunday"], "Weekends"],
    [WEEK, "Every day"],
    [["friday"], "Fridays"],
    [["monday"], "Mondays"],
    [["monday", "wednesday", "friday"], "Mon, Wed, Fri"],
    [["sunday", "monday"], "Mon, Sun"],
  ] as const)("%p reads %p", (days, label) => {
    expect(daysLabel(days)).toBe(label);
  });
});

describe("toggleDay", () => {
  test("adds a day in week order", () => {
    expect(toggleDay(["friday", "monday"], "wednesday")).toEqual([
      "monday",
      "wednesday",
      "friday",
    ]);
  });

  test("removes a picked day", () => {
    expect(toggleDay(["monday", "friday"], "monday")).toEqual(["friday"]);
  });
});

describe("clock times", () => {
  test("every half hour across the day, in order", () => {
    const times = clockTimes("09:00");
    expect(times).toHaveLength(48);
    expect(times[0]).toBe("00:00");
    expect(times[19]).toBe("09:30");
    expect(times.at(-1)).toBe("23:30");
  });

  test("a stored time off the half hour stays pickable, in order", () => {
    const times = clockTimes("09:15");
    expect(times).toHaveLength(49);
    expect(times[19]).toBe("09:15");
  });

  test("labels drop the leading zero of the hour", () => {
    expect(clockLabel("09:00")).toBe("9:00");
    expect(clockLabel("16:00")).toBe("16:00");
    expect(clockLabel("00:30")).toBe("0:30");
  });
});
