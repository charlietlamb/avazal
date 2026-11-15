import { describe, expect, test } from "bun:test";
import { DEFAULT_KEYBOARD } from "@/keyboard/keybindings";
import { sheetSections } from "@/keyboard/sheet-sections";

const sections = (needle: string, onDesktop = false) =>
  sheetSections("Mail", {
    mod: "⌘",
    needle,
    onDesktop,
    settings: DEFAULT_KEYBOARD,
  });

describe("sheetSections", () => {
  test("puts the current space first", () => {
    expect(sections("")[0]?.section).toBe("Mail");
  });

  test("filters by name and by key text, dropping empty sections", () => {
    expect(
      sections("mark as").map(({ rows, section }) => [
        section,
        rows.map((row) => row.label),
      ])
    ).toEqual([["Mail", ["Mark as read", "Mark as unread"]]]);
    expect(sections("g d")[0]?.rows.map((row) => row.label)).toEqual([
      "Go to drafts",
    ]);
    expect(sections("⌘k")[0]?.rows.map((row) => row.label)).toEqual([
      "Command menu",
    ]);
  });

  test("leaves desktop-only commands out of the web", () => {
    const labels = (onDesktop: boolean) =>
      sections("tab", onDesktop).flatMap(({ rows }) =>
        rows.map((row) => row.label)
      );
    expect(labels(false)).not.toContain("New tab");
    expect(labels(true)).toContain("New tab");
  });

  test("an unmatched filter leaves nothing", () => {
    expect(sections("zzz")).toEqual([]);
  });
});
