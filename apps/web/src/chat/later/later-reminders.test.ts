import { describe, expect, test } from "bun:test";
import { reminderAt, reminderLabel } from "@/chat/later/later-reminders";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00Z");

describe("reminderLabel", () => {
  test("labels reminders relative to now", () => {
    expect(reminderLabel(null, NOW, ZONE)).toBe("Remind me");
    expect(reminderLabel(new Date("2026-10-21T15:00:00Z"), NOW, ZONE)).toBe(
      "Today 4:00 PM"
    );
    expect(reminderLabel(new Date("2026-10-22T08:00:00Z"), NOW, ZONE)).toBe(
      "Tomorrow 9:00 AM"
    );
    expect(reminderLabel(new Date("2026-10-24T08:00:00Z"), NOW, ZONE)).toBe(
      "Sat 9:00 AM"
    );
    expect(reminderLabel(new Date("2026-11-12T09:00:00Z"), NOW, ZONE)).toBe(
      "12 Nov 9:00 AM"
    );
  });

  test("marks past reminders overdue", () => {
    expect(reminderLabel(new Date("2026-10-19T08:00:00Z"), NOW, ZONE)).toBe(
      "Overdue · Mon 9:00 AM"
    );
  });
});

describe("reminderAt", () => {
  test("relative presets add minutes", () => {
    expect(reminderAt("20m", NOW, ZONE, "09:00")).toEqual(
      new Date("2026-10-21T09:35:00Z")
    );
    expect(reminderAt("3h", NOW, ZONE, "09:00")).toEqual(
      new Date("2026-10-21T12:15:00Z")
    );
  });

  test("tomorrow and next week use the default reminder time", () => {
    expect(reminderAt("tomorrow", NOW, ZONE, "08:30")).toEqual(
      new Date("2026-10-22T07:30:00Z")
    );
    expect(reminderAt("nextWeek", NOW, ZONE, "09:00")).toEqual(
      new Date("2026-10-26T09:00:00Z")
    );
  });
});
