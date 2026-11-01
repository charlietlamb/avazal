import { describe, expect, test } from "bun:test";
import {
  formatTaskDate,
  parseTaskDate,
  parseValueInput,
  sameValue,
  valueInput,
} from "@/tasks/value-input";

describe("task dates", () => {
  test("reads relative days, this year and other years", () => {
    expect(formatTaskDate("2026-11-01", "2026-11-01")).toBe("Today");
    expect(formatTaskDate("2026-11-02", "2026-11-01")).toBe("Tomorrow");
    expect(formatTaskDate("2026-10-31", "2026-11-01")).toBe("Yesterday");
    expect(formatTaskDate("2026-11-07", "2026-11-01")).toBe("7 Nov");
    expect(formatTaskDate("2027-01-09", "2026-11-01")).toBe("9 Jan 2027");
  });

  test("parses typed dates in either order and rejects impossible ones", () => {
    expect(parseTaskDate("7 Nov", 2026)).toBe("2026-11-07");
    expect(parseTaskDate("Nov 7", 2026)).toBe("2026-11-07");
    expect(parseTaskDate("7 November 2027", 2026)).toBe("2027-11-07");
    expect(parseTaskDate("2026-02-03", 2020)).toBe("2026-02-03");
    expect(parseTaskDate("31 Feb", 2026)).toBeNull();
    expect(parseTaskDate("soon", 2026)).toBeNull();
  });
});

describe("value input", () => {
  test("round-trips text, numbers, dates and links", () => {
    for (const [kind, raw] of [
      ["Text", "Fix push meters"],
      ["Number", "1240"],
      ["Date", "2026-11-07"],
      ["Link", "https://github.com/useautumn/autumn/pull/5502"],
    ] as const) {
      expect(valueInput(parseValueInput(kind, raw, 2026) ?? undefined)).toBe(
        raw
      );
    }
  });

  test("blank clears, bad numbers and dates refuse", () => {
    expect(parseValueInput("Text", "  ", 2026)).toEqual({ _tag: "Empty" });
    expect(parseValueInput("Number", "1,240", 2026)).toEqual({
      _tag: "Number",
      value: 1240,
    });
    expect(parseValueInput("Number", "lots", 2026)).toBeNull();
    expect(parseValueInput("Date", "someday", 2026)).toBeNull();
  });

  test("compares values structurally", () => {
    expect(sameValue(undefined, { _tag: "Empty" })).toBe(true);
    expect(
      sameValue(
        { _tag: "Choices", ids: ["a"] },
        { _tag: "Choices", ids: ["b"] }
      )
    ).toBe(false);
  });
});
