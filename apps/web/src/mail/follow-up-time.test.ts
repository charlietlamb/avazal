import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import { followUpNextDay, followUpSendLabel } from "@/mail/follow-up-time";

const at = (iso: string) => DateTime.unsafeMake(iso);

describe("follow-up time", () => {
  test("labels weekday and clock with period", () => {
    expect([
      followUpSendLabel(at("2025-10-23T09:00:00Z")),
      followUpSendLabel(at("2025-10-20T15:30:00Z")),
    ]).toEqual(["Thu 9:00 AM", "Mon 3:30 PM"]);
  });

  test("moves to nine the next day", () => {
    expect(
      DateTime.formatIso(followUpNextDay(at("2025-10-23T14:20:00Z")))
    ).toBe("2025-10-24T09:00:00.000Z");
  });
});
