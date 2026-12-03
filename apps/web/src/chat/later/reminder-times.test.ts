import { describe, expect, test } from "bun:test";
import { reminderTimes } from "@/chat/later/reminder-times";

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
