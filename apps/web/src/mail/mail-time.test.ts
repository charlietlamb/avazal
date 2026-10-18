import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import {
  dayRange,
  daysBetween,
  listTime,
  messageTime,
  nextWeekMorning,
  tomorrowMorning,
  weekdayClock,
} from "@/mail/mail-time";

const now = DateTime.unsafeMake("2025-10-18T10:00:00Z");
const at = (iso: string) => DateTime.unsafeMake(iso);

describe("mail time", () => {
  test("list rows show a clock today and a day otherwise", () => {
    expect([
      listTime(at("2025-10-18T09:58:00Z"), now),
      listTime(at("2025-10-17T16:15:00Z"), now),
    ]).toEqual(["9:58", "Oct 17"]);
  });

  test("messages show the period today", () => {
    expect(messageTime(at("2025-10-18T07:58:00Z"), now)).toBe("7:58 AM");
  });

  test("follow ups read as weekday and clock", () => {
    expect(weekdayClock(at("2025-10-23T09:00:00Z"))).toBe("Thu 9:00");
  });

  test("waiting age counts whole days", () => {
    expect(daysBetween(at("2025-10-15T10:00:00Z"), now)).toBe(3);
  });

  test("ranges collapse the repeated month", () => {
    expect(
      dayRange(at("2025-10-10T10:12:00Z"), at("2025-10-14T17:45:00Z"))
    ).toBe("Oct 10 – 14");
  });

  test("reminders land at nine", () => {
    expect([
      DateTime.formatIso(tomorrowMorning(now)),
      DateTime.formatIso(nextWeekMorning(now)),
    ]).toEqual(["2025-10-19T09:00:00.000Z", "2025-10-20T09:00:00.000Z"]);
  });
});
