import { describe, expect, test } from "bun:test";
import {
  dndEndLabel,
  dndUntil,
  isPaused,
} from "@/components/chat/status/dnd-durations";
import { statusExpiresAt } from "@/components/chat/status/status-presets";
import {
  offsetLabel,
  untilLabel,
  zoneCity,
} from "@/components/chat/status/status-time";

const LONDON = "Europe/London";
const NOW = new Date("2026-10-21T14:40:00Z");

describe("status clear after", () => {
  test("relative presets add minutes", () => {
    expect(statusExpiresAt("30m", NOW, LONDON)?.toISOString()).toBe(
      "2026-10-21T15:10:00.000Z"
    );
    expect(statusExpiresAt("1h", NOW, LONDON)?.toISOString()).toBe(
      "2026-10-21T15:40:00.000Z"
    );
    expect(statusExpiresAt("4h", NOW, LONDON)?.toISOString()).toBe(
      "2026-10-21T18:40:00.000Z"
    );
  });

  test("today and this week end in the local zone", () => {
    expect(statusExpiresAt("today", NOW, LONDON)?.toISOString()).toBe(
      "2026-10-21T22:59:00.000Z"
    );
    expect(statusExpiresAt("week", NOW, LONDON)?.toISOString()).toBe(
      "2026-10-25T23:59:00.000Z"
    );
    expect(
      statusExpiresAt("today", NOW, "America/New_York")?.toISOString()
    ).toBe("2026-10-22T03:59:00.000Z");
  });

  test("don't clear has no expiry", () => {
    expect(statusExpiresAt("never", NOW, LONDON)).toBeNull();
  });
});

describe("pause notifications", () => {
  test("durations resolve to an end time", () => {
    expect(dndUntil("30m", NOW, LONDON).toISOString()).toBe(
      "2026-10-21T15:10:00.000Z"
    );
    expect(dndUntil("2h", NOW, LONDON).toISOString()).toBe(
      "2026-10-21T16:40:00.000Z"
    );
    expect(dndUntil("tomorrow", NOW, LONDON).toISOString()).toBe(
      "2026-10-22T08:00:00.000Z"
    );
    expect(dndUntil("next-week", NOW, LONDON).toISOString()).toBe(
      "2026-10-26T09:00:00.000Z"
    );
  });

  test("next week from a Monday is the following Monday", () => {
    const monday = new Date("2026-10-26T10:00:00Z");
    expect(dndUntil("next-week", monday, LONDON).toISOString()).toBe(
      "2026-11-02T09:00:00.000Z"
    );
  });

  test("end times show the clock, with the weekday past tomorrow", () => {
    expect(dndEndLabel(dndUntil("30m", NOW, LONDON), NOW, LONDON)).toBe(
      "4:10 PM"
    );
    expect(dndEndLabel(dndUntil("tomorrow", NOW, LONDON), NOW, LONDON)).toBe(
      "9:00 AM"
    );
    expect(dndEndLabel(dndUntil("next-week", NOW, LONDON), NOW, LONDON)).toBe(
      "Mon 9:00 AM"
    );
  });

  test("paused only while the end is in the future", () => {
    expect(isPaused(new Date("2026-10-21T15:00:00Z"), NOW)).toBe(true);
    expect(isPaused(new Date("2026-10-21T14:00:00Z"), NOW)).toBe(false);
    expect(isPaused(null, NOW)).toBe(false);
  });
});

describe("profile time labels", () => {
  test("until reads as a clock, tomorrow or a date", () => {
    expect(untilLabel(new Date("2026-10-21T14:00:00Z"), NOW, LONDON)).toBe(
      "until 3:00 PM"
    );
    expect(untilLabel(new Date("2026-10-22T08:00:00Z"), NOW, LONDON)).toBe(
      "until tomorrow"
    );
    expect(untilLabel(new Date("2026-10-26T09:00:00Z"), NOW, LONDON)).toBe(
      "until Mon 26 Oct"
    );
  });

  test("offset compares the two zones at now", () => {
    expect(offsetLabel(NOW, "America/Los_Angeles", LONDON)).toBe(
      "8 hours behind you"
    );
    expect(offsetLabel(NOW, "Europe/Berlin", LONDON)).toBe(
      "1 hour ahead of you"
    );
    expect(offsetLabel(NOW, "Asia/Kolkata", LONDON)).toBe(
      "4.5 hours ahead of you"
    );
    expect(offsetLabel(NOW, LONDON, LONDON)).toBe("Same time as you");
  });

  test("city comes from the zone name", () => {
    expect(zoneCity("America/Los_Angeles")).toBe("Los Angeles");
    expect(zoneCity("Europe/London")).toBe("London");
  });
});
