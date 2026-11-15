import { describe, expect, test } from "bun:test";
import {
  type GlobalPath,
  globalCommandGroups,
} from "@/command-menu/sources/global-commands";

const groups = (go: (to: GlobalPath) => void = () => undefined) =>
  globalCommandGroups({
    go,
    mod: "⌘",
    openShortcuts: () => undefined,
    selectTheme: () => undefined,
    toggleTheme: () => undefined,
  }).flatMap((entry) => entry.items);

describe("globalCommandGroups", () => {
  test("follows the rail and shows each command's current keys", () => {
    const visited: GlobalPath[] = [];
    const items = groups((to) => visited.push(to));
    for (const item of items.slice(0, 6)) {
      item.onSelect();
    }
    expect(visited).toEqual([
      "/chat",
      "/calendar",
      "/",
      "/files",
      "/agents",
      "/settings",
    ]);
    expect(items.slice(0, 7).map((item) => [item.label, item.hint])).toEqual([
      ["Go to Slack", "G C"],
      ["Go to Calendar", "G L"],
      ["Go to Email", "G M"],
      ["Go to Files", "G F"],
      ["Go to Agents", "G A"],
      ["Settings", "⌘,"],
      ["Toggle theme", "⇧T"],
    ]);
  });

  test("offers the shortcuts sheet everywhere", () => {
    expect(groups().find((item) => item.key === "help.toggle")?.label).toBe(
      "Keyboard shortcuts"
    );
  });

  test("jumps to every settings section", () => {
    expect(groups().map((item) => item.label)).toContain("Draft settings");
  });
});
