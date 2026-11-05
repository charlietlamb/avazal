import { describe, expect, test } from "bun:test";
import { constantTimeEqual } from "../src/constant-time";

describe("constantTimeEqual", () => {
  test.each([
    ["abc", "abc", true],
    ["abc", "abd", false],
    ["abc", "abcd", false],
    ["", "", true],
    ["é", "e", false],
  ])("%p vs %p", (a, b, equal) => {
    expect(constantTimeEqual(a, b)).toBe(equal);
  });
});
