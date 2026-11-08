import { describe, expect, test } from "bun:test";
import { reminderClock, reminderTimes } from "@/chat/later/reminder-times";

describe("reminderTimes", () => {
  test("offers 6:00 AM to 8:00 PM hourly", () => {
    const times = reminderTimes("09:00");
    expect(times).toHaveLength(15);
    expect(times[0]).toBe("06:00");
    expect(times.at(-1)).toBe("20:00");
  });

  test("keeps a saved time that is off the hour", () => {
    expect(reminderTimes("09:30")).toContain("09:30");
    expect(reminderTimes("09:30").indexOf("09:30")).toBe(4);
  });
});

describe("reminderClock", () => {
  test("reads the stored 24-hour time as a 12-hour clock", () => {
    expect(reminderClock("09:00")).toBe("9:00 AM");
    expect(reminderClock("20:00")).toBe("8:00 PM");
    expect(reminderClock("12:00")).toBe("12:00 PM");
  });
});
