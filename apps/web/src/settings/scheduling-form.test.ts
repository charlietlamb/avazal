import { describe, expect, test } from "bun:test";
import type { WeeklyRange } from "@avazal/schema/scheduling";
import {
  addRange,
  clockToMinutes,
  durationLabel,
  minutesToClock,
  preferencesProblem,
  rangeProblem,
  rangesOn,
  removeRange,
  updateRange,
  withValue,
} from "@/settings/scheduling-form";

const monday = (start: number, end: number): WeeklyRange =>
  ({ day: "monday", start, end }) as WeeklyRange;

describe("scheduling form", () => {
  test("converts minutes of the day to a clock and back", () => {
    expect(minutesToClock(540)).toBe("09:00");
    expect(minutesToClock(1440)).toBe("24:00");
    expect(clockToMinutes("14:30")).toBe(870);
  });

  test("lists one day's ranges in time order, keeping each range's index", () => {
    const ranges = [
      monday(840, 1080),
      { day: "tuesday", start: 540, end: 1020 } as WeeklyRange,
      monday(540, 720),
    ];
    expect(rangesOn(ranges, "monday")).toEqual([
      { index: 2, range: monday(540, 720) },
      { index: 0, range: monday(840, 1080) },
    ]);
  });

  test("adds a split range after the day's last range, then edits and removes it", () => {
    const split = addRange([monday(540, 720)], "monday");
    expect(split).toEqual([monday(540, 720), monday(720, 780)]);
    const edited = updateRange(split, 1, { start: 840, end: 1080 });
    expect(edited).toEqual([monday(540, 720), monday(840, 1080)]);
    expect(removeRange(edited, 0)).toEqual([monday(840, 1080)]);
  });

  test("a range that ends before it starts is a problem", () => {
    expect(rangeProblem(monday(540, 1020))).toBeNull();
    expect(rangeProblem(monday(1020, 540))).toBe(
      "End time must be after the start time"
    );
    expect(rangeProblem(monday(540, 540))).toBe(
      "End time must be after the start time"
    );
  });
});

describe("scheduling options", () => {
  test("names durations the way people say them", () => {
    expect(durationLabel(0)).toBe("None");
    expect(durationLabel(45)).toBe("45 min");
    expect(durationLabel(90)).toBe("1 hr 30 min");
    expect(durationLabel(240)).toBe("4 hr");
    expect(durationLabel(2880)).toBe("2 days");
  });

  test("keeps a saved value that isn't one of the presets", () => {
    expect(withValue([15, 30], 25)).toEqual([15, 25, 30]);
    expect(withValue([15, 30], 30)).toEqual([15, 30]);
  });

  test("the first broken range in working hours or focus time blocks saving", () => {
    expect(
      preferencesProblem({ workingHours: [monday(540, 1020)], focusBlocks: [] })
    ).toBeNull();
    expect(
      preferencesProblem({
        workingHours: [monday(540, 1020)],
        focusBlocks: [monday(600, 540)],
      })
    ).toBe("End time must be after the start time");
  });
});
