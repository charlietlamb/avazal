import { describe, expect, test } from "bun:test";
import {
  firstThemeOption,
  themeOptionGroups,
} from "@/command-menu/theme-options";

const labels = (query: string) =>
  themeOptionGroups(query).map((group) => [
    group.heading,
    group.options.map((option) => option.label),
  ]);

describe("themeOptionGroups", () => {
  test("lists system, the base themes and both custom groups", () => {
    const groups = themeOptionGroups("");
    expect(groups.map((group) => group.heading)).toEqual([
      null,
      "Dark themes",
      "Light themes",
    ]);
    expect(groups[0]?.options.map((option) => option.value)).toEqual([
      "system",
      "light",
      "dark",
    ]);
  });

  test("filters by name and drops empty groups", () => {
    expect(labels("drac")).toEqual([["Dark themes", ["Dracula"]]]);
    expect(firstThemeOption("drac")?.value).toBe("dracula");
    expect(themeOptionGroups("qzx")).toEqual([]);
  });

  test("matches a theme's mode", () => {
    const dark = themeOptionGroups("dark").flatMap((group) => group.options);
    expect(dark.every((option) => option.mode === "dark")).toBe(true);
    expect(dark.map((option) => option.value)).toContain("dracula");
  });
});
