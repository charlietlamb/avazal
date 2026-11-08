import { describe, expect, test } from "bun:test";
import { sendPresets } from "@/mail/sending/schedule/send-presets";

const presetsAt = (now: string, timeZone: string) =>
  sendPresets(new Date(now), timeZone).map(({ id, at }) => [
    id,
    at.toISOString(),
  ]);

describe("sendPresets in Europe/London", () => {
  test("the day before spring forward puts the mornings on BST", () => {
    expect(presetsAt("2026-03-28T12:00:00Z", "Europe/London")).toEqual([
      ["laterToday", "2026-03-28T18:00:00.000Z"],
      ["tomorrowMorning", "2026-03-29T07:00:00.000Z"],
      ["mondayMorning", "2026-03-30T07:00:00.000Z"],
    ]);
  });

  test("the day before fall back puts the mornings back on GMT", () => {
    expect(presetsAt("2026-10-24T09:00:00Z", "Europe/London")).toEqual([
      ["laterToday", "2026-10-24T17:00:00.000Z"],
      ["tomorrowMorning", "2026-10-25T08:00:00.000Z"],
      ["mondayMorning", "2026-10-26T08:00:00.000Z"],
    ]);
  });

  test("on a Sunday Monday morning is tomorrow, so only tomorrow shows", () => {
    expect(presetsAt("2026-03-29T09:00:00Z", "Europe/London")).toEqual([
      ["laterToday", "2026-03-29T17:00:00.000Z"],
      ["tomorrowMorning", "2026-03-30T07:00:00.000Z"],
    ]);
  });

  test("on a Monday, Monday morning is next week", () => {
    expect(presetsAt("2026-10-19T07:30:00Z", "Europe/London")).toEqual([
      ["laterToday", "2026-10-19T17:00:00.000Z"],
      ["tomorrowMorning", "2026-10-20T07:00:00.000Z"],
      ["mondayMorning", "2026-10-26T08:00:00.000Z"],
    ]);
  });
});

describe("sendPresets in America/New_York", () => {
  test("a minute before 5pm still offers later today, across spring forward", () => {
    expect(presetsAt("2026-03-07T21:59:00Z", "America/New_York")).toEqual([
      ["laterToday", "2026-03-07T23:00:00.000Z"],
      ["tomorrowMorning", "2026-03-08T12:00:00.000Z"],
      ["mondayMorning", "2026-03-09T12:00:00.000Z"],
    ]);
  });

  test("from 5pm later today is hidden, and fall back moves the mornings to EST", () => {
    expect(presetsAt("2026-10-31T21:00:00Z", "America/New_York")).toEqual([
      ["tomorrowMorning", "2026-11-01T13:00:00.000Z"],
      ["mondayMorning", "2026-11-02T13:00:00.000Z"],
    ]);
  });

  test("late evening local time is still the local day, not the UTC day", () => {
    expect(presetsAt("2026-10-20T03:30:00Z", "America/New_York")).toEqual([
      ["tomorrowMorning", "2026-10-20T12:00:00.000Z"],
      ["mondayMorning", "2026-10-26T12:00:00.000Z"],
    ]);
  });
});
