import { describe, expect, test } from "bun:test";
import { dayClock, draftAge } from "@/chat/saved-time";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00Z");

describe("dayClock", () => {
  test("names today, tomorrow, the weekday, then the date", () => {
    expect(dayClock(new Date("2026-10-21T16:00:00Z"), NOW, ZONE)).toBe(
      "Today 17:00"
    );
    expect(dayClock(new Date("2026-10-22T08:00:00Z"), NOW, ZONE)).toBe(
      "Tomorrow 09:00"
    );
    expect(dayClock(new Date("2026-10-20T15:40:00Z"), NOW, ZONE)).toBe(
      "Yesterday 16:40"
    );
    expect(dayClock(new Date("2026-10-26T09:00:00Z"), NOW, ZONE)).toBe(
      "Mon 09:00"
    );
    expect(dayClock(new Date("2026-12-01T09:00:00Z"), NOW, ZONE)).toBe(
      "1 Dec 09:00"
    );
  });
});

describe("draftAge", () => {
  test("says how long ago today, else the day", () => {
    expect(draftAge(new Date("2026-10-21T09:03:00Z"), NOW, ZONE)).toBe(
      "12 min ago"
    );
    expect(draftAge(new Date("2026-10-20T09:03:00Z"), NOW, ZONE)).toBe(
      "Yesterday"
    );
  });
});
