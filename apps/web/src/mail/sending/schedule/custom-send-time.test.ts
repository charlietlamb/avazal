import { describe, expect, test } from "bun:test";
import { customSendTime } from "@/mail/sending/schedule/custom-send-time";

const NOW = new Date("2026-10-19T10:00:00Z");

const pick = (
  date: { year: number; month: number; day: number },
  time: string,
  timeZone = "Europe/London"
) => {
  const result = customSendTime(date, time, NOW, timeZone);
  return result.kind === "ready" ? result.at.toISOString() : result.message;
};

describe("customSendTime", () => {
  test("reads the picked day and clock in the user's zone, either side of fall back", () => {
    expect([
      pick({ year: 2026, month: 10, day: 24 }, "09:15"),
      pick({ year: 2026, month: 10, day: 26 }, "09:15"),
      pick({ year: 2026, month: 11, day: 2 }, "09:15", "America/New_York"),
    ]).toEqual([
      "2026-10-24T08:15:00.000Z",
      "2026-10-26T09:15:00.000Z",
      "2026-11-02T14:15:00.000Z",
    ]);
  });

  test("a clock skipped by spring forward lands just after it, and a repeated one picks the first", () => {
    expect([
      pick({ year: 2027, month: 3, day: 28 }, "01:30"),
      pick({ year: 2026, month: 10, day: 25 }, "01:30"),
      pick({ year: 2027, month: 3, day: 14 }, "02:30", "America/New_York"),
    ]).toEqual([
      "2027-03-28T01:30:00.000Z",
      "2026-10-25T00:30:00.000Z",
      "2027-03-14T07:30:00.000Z",
    ]);
  });

  test("refuses a missing clock, the past, and more than a year out", () => {
    expect([
      pick({ year: 2026, month: 10, day: 20 }, ""),
      pick({ year: 2026, month: 10, day: 19 }, "10:59"),
      pick({ year: 2027, month: 10, day: 21 }, "08:00"),
    ]).toEqual([
      "Pick a time.",
      "Pick a time in the future.",
      "Pick a time in the next year.",
    ]);
  });
});
