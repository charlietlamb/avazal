import { describe, expect, test } from "bun:test";
import { TimeZone, type WeeklyRange } from "@avazal/schema/calendar/scheduling";
import { Schema } from "effect";
import {
  addRange,
  blocksSummary,
  clockToMinutes,
  durationLabel,
  minutesToClock,
  parseClock,
  preferencesProblem,
  rangeProblem,
  rangesOn,
  removeRange,
  timeZoneOptions,
  updateRange,
  withValue,
} from "@/settings/scheduling/scheduling-form";

const monday = (start: number, end: number): WeeklyRange =>
  ({ day: "monday", start, end }) as WeeklyRange;

describe("scheduling form", () => {
  test("converts minutes of the day to a clock and back", () => {
    expect(minutesToClock(540)).toBe("09:00");
    expect(minutesToClock(1440)).toBe("24:00");
    expect(clockToMinutes("14:30")).toBe(870);
  });

  test("reads typed times with or without a colon", () => {
    expect(parseClock("9")).toBe(540);
    expect(parseClock("9:30")).toBe(570);
    expect(parseClock("0930")).toBe(570);
    expect(parseClock(" 17:00 ")).toBe(1020);
    expect(parseClock("24:00")).toBe(1440);
    expect(parseClock("12:30 PM")).toBe(750);
    expect(parseClock("12am")).toBe(0);
    expect(parseClock("9:30p")).toBe(1290);
    expect(parseClock("13:00 PM")).toBeNull();
    expect(parseClock("24:30")).toBeNull();
    expect(parseClock("9:75")).toBeNull();
    expect(parseClock("noon")).toBeNull();
    expect(parseClock("")).toBeNull();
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
  test("offers only zones the schema accepts, in order, with UTC and the saved zone", () => {
    const current = Schema.decodeSync(TimeZone)("Europe/London");
    const options = timeZoneOptions(current);
    expect(options.every(Schema.is(TimeZone))).toBe(true);
    expect(options).toContain(current);
    expect(options).toContain(Schema.decodeSync(TimeZone)("UTC"));
    expect([...options].sort((a, b) => a.localeCompare(b))).toEqual([
      ...options,
    ]);
  });

  test("names durations the way people say them", () => {
    expect(durationLabel(0)).toBe("None");
    expect(durationLabel(45)).toBe("45 min");
    expect(durationLabel(90)).toBe("1 hr 30 min");
    expect(durationLabel(60)).toBe("1 hour");
    expect(durationLabel(240)).toBe("4 hours");
    expect(durationLabel(1440)).toBe("1 day");
    expect(durationLabel(2880)).toBe("2 days");
  });

  test("counts focus blocks", () => {
    expect(blocksSummary([])).toBe("None");
    expect(blocksSummary([monday(540, 600)])).toBe("1 block");
    expect(blocksSummary([monday(540, 600), monday(840, 900)])).toBe(
      "2 blocks"
    );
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
