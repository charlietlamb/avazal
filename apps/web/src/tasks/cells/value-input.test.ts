import { describe, expect, test } from "bun:test";
import {
  parseValueInput,
  sameValue,
  valueInput,
} from "@/tasks/cells/value-input";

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
