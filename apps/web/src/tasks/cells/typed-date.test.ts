import { describe, expect, test } from "bun:test";
import { dateSuggestions } from "@/tasks/cells/typed-date";

const SUNDAY = "2026-11-22";

const isos = (raw: string, today = SUNDAY) =>
  dateSuggestions(raw, today).map((option) => option.iso);

describe("typed dates", () => {
  test("weekdays offer this one and the next", () => {
    expect(dateSuggestions("fri", SUNDAY)).toEqual([
      { iso: "2026-11-27", name: "Friday", detail: "Nov 27" },
      { iso: "2026-12-04", name: "Next Friday", detail: "Dec 4" },
    ]);
    expect(isos("next fri")).toEqual(["2026-12-04"]);
    expect(isos("sun")).toEqual(["2026-11-29", "2026-12-06"]);
  });

  test("relative words and spans", () => {
    expect(isos("tom")).toEqual(["2026-11-23"]);
    expect(dateSuggestions("today", SUNDAY)[0]?.detail).toBe("Today");
    expect(isos("next week")).toEqual(["2026-11-29"]);
    expect(isos("in 3 days")).toEqual(["2026-11-25"]);
    expect(isos("2w")).toEqual(["2026-12-06"]);
  });

  test("calendar dates roll past ones into next year unless a year is typed", () => {
    expect(dateSuggestions("dec 3", SUNDAY)).toEqual([
      { iso: "2026-12-03", name: "Thursday", detail: "Dec 3" },
    ]);
    expect(isos("jan 5")).toEqual(["2027-01-05"]);
    expect(isos("jan 5 2026")).toEqual(["2026-01-05"]);
  });

  test("ignores noise and one-letter input", () => {
    expect(isos("")).toEqual([]);
    expect(isos("t")).toEqual([]);
    expect(isos("soon")).toEqual([]);
  });
});
