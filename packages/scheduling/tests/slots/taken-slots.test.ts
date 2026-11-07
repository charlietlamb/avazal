import { describe, expect, test } from "bun:test";
import { staleReason, takenSlots } from "../../src/domain/taken-slots";
import { span } from "../support";

const slot = (from: string, to: string, label: string) => ({
  start: new Date(from),
  end: new Date(to),
  label,
});

const tuesday = slot(
  "2026-10-27T15:00:00Z",
  "2026-10-27T15:30:00Z",
  "Tue 27 Oct 3pm GMT"
);
const thursday = slot(
  "2026-10-29T14:00:00Z",
  "2026-10-29T14:30:00Z",
  "Thu 29 Oct 2pm GMT"
);

describe("takenSlots", () => {
  test("a slot still inside a free interval is not taken", () => {
    expect(
      takenSlots(
        [tuesday, thursday],
        [
          span("2026-10-27T09:00:00Z", "2026-10-27T17:00:00Z"),
          span("2026-10-29T09:00:00Z", "2026-10-29T17:00:00Z"),
        ]
      )
    ).toEqual([]);
  });

  test("a slot partly or fully booked is taken", () => {
    expect(
      takenSlots(
        [tuesday, thursday],
        [
          span("2026-10-27T09:00:00Z", "2026-10-27T17:00:00Z"),
          span("2026-10-29T14:15:00Z", "2026-10-29T17:00:00Z"),
        ]
      )
    ).toEqual([thursday]);
  });
});

describe("staleReason", () => {
  test("names the booked times", () => {
    expect(staleReason([thursday])).toBe("Thu 29 Oct 2pm GMT got booked");
    expect(staleReason([tuesday, thursday])).toBe(
      "Tue 27 Oct 3pm GMT and Thu 29 Oct 2pm GMT got booked"
    );
  });
});
