import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import { laterReminders, morningIn } from "@/mail/remind-options";

const NOW = DateTime.unsafeMake("2025-10-18T10:00:00Z");

describe("remind options", () => {
  test("morningIn lands on 9:00 the given number of days out", () => {
    expect(DateTime.formatIso(morningIn(NOW, 3))).toBe(
      "2025-10-21T09:00:00.000Z"
    );
  });

  test("laterReminders offers next Monday and three days out", () => {
    expect(
      laterReminders(NOW).map((option) => [
        option.label,
        DateTime.formatIso(option.at),
      ])
    ).toEqual([
      ["Remind me next week", "2025-10-20T09:00:00.000Z"],
      ["Remind me if no reply in 3 days", "2025-10-21T09:00:00.000Z"],
    ]);
  });
});
