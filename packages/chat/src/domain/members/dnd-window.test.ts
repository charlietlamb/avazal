import { describe, expect, test } from "bun:test";
import { dndActiveUntil } from "./dnd-window";

const at = (iso: string) => new Date(`2026-12-01T${iso}:00Z`);
const day = (offset: number, iso: string) =>
  new Date(at(iso).getTime() + offset * 86_400_000);

const overnight = {
  dndUntil: null,
  dndScheduleStart: at("22:00"),
  dndScheduleEnd: day(1, "08:00"),
};

describe("dndActiveUntil", () => {
  test("a running snooze holds until it ends", () => {
    expect(
      dndActiveUntil(
        { dndUntil: at("12:30"), dndScheduleStart: null, dndScheduleEnd: null },
        at("12:00")
      )
    ).toEqual(at("12:30"));
  });

  test("an expired snooze and no schedule is not do not disturb", () => {
    expect(
      dndActiveUntil(
        { dndUntil: at("11:00"), dndScheduleStart: null, dndScheduleEnd: null },
        at("12:00")
      )
    ).toBeNull();
  });

  test.each([
    ["before the window", at("21:59"), null],
    ["at the start", at("22:00"), day(1, "08:00")],
    ["inside the window", day(1, "03:00"), day(1, "08:00")],
    ["at the end", day(1, "08:00"), null],
    ["at the same time the following night", day(2, "03:00"), null],
  ] as const)("looks up an absolute overnight window %s", (_, now, until) => {
    expect(dndActiveUntil(overnight, now)).toEqual(until);
  });

  test("overlapping snooze and schedule hold until the later end", () => {
    const now = day(1, "03:00");
    expect(
      dndActiveUntil({ ...overnight, dndUntil: day(1, "04:00") }, now)
    ).toEqual(day(1, "08:00"));
    expect(
      dndActiveUntil({ ...overnight, dndUntil: day(1, "09:00") }, now)
    ).toEqual(day(1, "09:00"));
  });

  test.each([
    ["21:59", at("21:59")],
    ["22:00", day(1, "08:00")],
    ["23:00", day(1, "08:00")],
  ] as const)("uses the continuous pause ending at %s or the scheduled end", (snoozeEnd, expected) => {
    expect(
      dndActiveUntil({ ...overnight, dndUntil: at(snoozeEnd) }, at("21:00"))
    ).toEqual(expected);
  });

  test.each([
    [
      "spring forward",
      "2026-03-07T22:00:00-05:00",
      "2026-03-08T08:00:00-04:00",
    ],
    ["fall back", "2026-10-31T22:00:00-04:00", "2026-11-01T08:00:00-05:00"],
  ])("holds an absolute overnight window across %s", (_, start, end) => {
    const window = {
      dndUntil: null,
      dndScheduleStart: new Date(start),
      dndScheduleEnd: new Date(end),
    };
    expect(
      dndActiveUntil(window, new Date(window.dndScheduleEnd.getTime() - 1))
    ).toEqual(window.dndScheduleEnd);
    expect(dndActiveUntil(window, window.dndScheduleEnd)).toBeNull();
  });

  test("does not replay a Friday pause on Saturday", () => {
    const friday = {
      dndUntil: null,
      dndScheduleStart: new Date("2026-12-04T18:00:00Z"),
      dndScheduleEnd: new Date("2026-12-04T21:00:00Z"),
    };
    expect(dndActiveUntil(friday, new Date("2026-12-05T19:00:00Z"))).toBeNull();
  });

  test("a window longer than a day is not repeated", () => {
    const weekend = {
      dndUntil: null,
      dndScheduleStart: at("18:00"),
      dndScheduleEnd: day(3, "08:00"),
    };
    expect(dndActiveUntil(weekend, day(2, "12:00"))).toEqual(day(3, "08:00"));
    expect(dndActiveUntil(weekend, day(4, "12:00"))).toBeNull();
  });
});
