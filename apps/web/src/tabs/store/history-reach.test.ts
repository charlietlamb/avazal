import { describe, expect, test } from "bun:test";
import { reachAfter } from "@/tabs/store/history-reach";

describe("reachAfter", () => {
  test("a push drops every entry ahead", () => {
    expect(reachAfter(5, "PUSH", 2)).toBe(2);
  });

  test("going back keeps the entries ahead", () => {
    expect(reachAfter(5, "BACK", 4)).toBe(5);
    expect(reachAfter(5, "GO", 1)).toBe(5);
  });

  test("moving past the known end extends it", () => {
    expect(reachAfter(2, "FORWARD", 3)).toBe(3);
    expect(reachAfter(2, "REPLACE", 2)).toBe(2);
  });
});
