import { describe, expect, test } from "bun:test";
import { slotLabel } from "../../src/domain/slot-label";

const slot = {
  start: new Date("2026-10-27T15:00:00Z"),
  end: new Date("2026-10-27T15:30:00Z"),
};

describe("slotLabel", () => {
  test("formats the slot in the owner's zone and theirs", () => {
    expect(slotLabel(slot, "Europe/London", "America/New_York")).toBe(
      "Tue 27 Oct 3pm GMT / 11am EDT"
    );
  });

  test("keeps minutes and drops the second zone when it matches", () => {
    expect(
      slotLabel(
        { ...slot, start: new Date("2026-10-27T15:30:00Z") },
        "Europe/London",
        null
      )
    ).toBe("Tue 27 Oct 3:30pm GMT");
    expect(slotLabel(slot, "Europe/London", "Europe/London")).toBe(
      "Tue 27 Oct 3pm GMT"
    );
  });
});
