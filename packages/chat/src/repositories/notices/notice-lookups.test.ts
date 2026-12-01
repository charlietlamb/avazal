import { describe, expect, test } from "bun:test";
import { dndActiveUntil } from "./notice-lookups";

const at = (iso: string) => new Date(`2026-12-01T${iso}:00Z`);
const day = (offset: number, iso: string) =>
  new Date(at(iso).getTime() + offset * 86_400_000);

const nightly = {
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
    ["before the first window", at("21:59"), null],
    ["inside the first window", at("23:00"), day(1, "08:00")],
    ["between windows", day(1, "12:00"), null],
    ["inside the next night's window", day(2, "03:00"), day(2, "08:00")],
  ] as const)("a nightly schedule %s", (_, now, until) => {
    expect(dndActiveUntil(nightly, now)).toEqual(until);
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
