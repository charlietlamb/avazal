import { describe, expect, test } from "bun:test";
import {
  type GlobalPath,
  globalCommandGroups,
} from "@/command-menu/sources/global-commands";

const rows = (desktop: boolean) => {
  const visited: GlobalPath[] = [];
  const groups = globalCommandGroups({
    desktop,
    go: (to) => visited.push(to),
    mod: "⌘",
    selectTheme: () => undefined,
    toggleTheme: () => undefined,
  });
  const items = groups.flatMap((entry) => entry.items);
  for (const item of items.slice(0, 6)) {
    item.onSelect();
  }
  return {
    visited,
    rows: items.slice(0, 7).map((item) => [item.label, item.hint]),
  };
};

describe("globalCommandGroups", () => {
  test("follows the rail and shows command 1 to 5 on desktop", () => {
    expect(rows(true)).toEqual({
      visited: ["/chat", "/calendar", "/", "/files", "/agents", "/settings"],
      rows: [
        ["Go to Slack", "⌘1"],
        ["Go to Calendar", "⌘2"],
        ["Go to Email", "⌘3"],
        ["Go to Files", "⌘4"],
        ["Go to Agents", "⌘5"],
        ["Settings", "⌘,"],
        ["Toggle theme", "T"],
      ],
    });
  });

  test("leaves the space hints off on the web", () => {
    expect(rows(false).rows.slice(0, 3)).toEqual([
      ["Go to Slack", null],
      ["Go to Calendar", null],
      ["Go to Email", null],
    ]);
  });

  test("jumps to every settings section", () => {
    const items = globalCommandGroups({
      desktop: false,
      go: () => undefined,
      mod: "Ctrl",
      selectTheme: () => undefined,
      toggleTheme: () => undefined,
    }).flatMap((entry) => entry.items);
    expect(items.map((item) => item.label)).toContain("Manage labels");
  });
});
