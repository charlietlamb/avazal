import { describe, expect, test } from "bun:test";
import { groupTitle } from "./group-title";

describe("groupTitle", () => {
  test("joins sorted first names", () => {
    expect(groupTitle(["Priya Raman", "Maya Chen", "Daniel Okafor"])).toBe(
      "Daniel, Maya, Priya"
    );
  });

  test("caps the list and counts the rest", () => {
    expect(groupTitle(["Ana B", "Bo C", "Cy D", "Di E", "Ed F", "Fi G"])).toBe(
      "Ana, Bo, Cy, Di +2"
    );
  });

  test("returns null when nobody is known", () => {
    expect(groupTitle([])).toBeNull();
    expect(groupTitle(["  "])).toBeNull();
  });
});
