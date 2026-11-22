import { describe, expect, test } from "bun:test";
import { matchesFilter } from "./matches-filter";

const keys = [
  { id: "2026-11-20", label: "Nov 20" },
  { id: "high", label: "High" },
];

describe("matchesFilter", () => {
  test.each([
    [{ _tag: "Is", values: ["high"] }, true],
    [{ _tag: "Is", values: ["low"] }, false],
    [{ _tag: "IsNot", values: ["high"] }, false],
    [{ _tag: "Contains", text: "hig" }, true],
    [{ _tag: "Empty" }, false],
    [{ _tag: "NotEmpty" }, true],
    [{ _tag: "Before", date: "2026-11-21" }, true],
    [{ _tag: "After", date: "2026-11-21" }, true],
  ] as const)("%o matches %p", (op, expected) => {
    expect(matchesFilter(op, keys)).toBe(expected);
  });

  test("an empty value only matches emptiness and is not", () => {
    expect(matchesFilter({ _tag: "Empty" }, [])).toBe(true);
    expect(matchesFilter({ _tag: "IsNot", values: ["high"] }, [])).toBe(true);
    expect(matchesFilter({ _tag: "Contains", text: "" }, [])).toBe(false);
  });
});
