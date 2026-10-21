import { describe, expect, test } from "bun:test";
import { missingTimes, offeredSlots } from "./proposed-slots";

const slot = (iso: string, label: string) => ({
  start: new Date(iso),
  end: new Date(Date.parse(iso) + 30 * 60_000),
  label,
});

const tuesday = slot("2026-10-27T15:00:00Z", "Tue 27 Oct 3pm GMT / 11am EDT");
const thursday = slot("2026-10-29T10:00:00Z", "Thu 29 Oct 10am GMT / 6am EDT");

const proposed = {
  slots: [tuesday, thursday],
  taken: [thursday],
};

describe("offeredSlots", () => {
  test("lists the proposed slots the body still names, marking booked ones", () => {
    expect(
      offeredSlots(
        proposed,
        "Would Tue 27 Oct 3pm GMT / 11am EDT or Thu 29 Oct 10am GMT / 6am EDT work?"
      )
    ).toEqual([
      { slot: tuesday, taken: false },
      { slot: thursday, taken: true },
    ]);
  });

  test("drops a slot the owner edited out of the body", () => {
    expect(
      offeredSlots(proposed, "Would Tue 27 Oct 3pm GMT / 11am EDT work?")
    ).toEqual([{ slot: tuesday, taken: false }]);
  });

  test("is empty without proposed slots", () => {
    expect(offeredSlots(null, "Tuesday?")).toEqual([]);
  });
});

describe("missingTimes", () => {
  const slot = { start: new Date(0), end: new Date(1), label: "Tue 3pm" };

  test("is true only when a meeting was asked for and no time was offered", () => {
    expect(missingTimes(null)).toBe(false);
    expect(missingTimes({ slots: [], taken: [] })).toBe(true);
    expect(missingTimes({ slots: [slot], taken: [] })).toBe(false);
  });
});
