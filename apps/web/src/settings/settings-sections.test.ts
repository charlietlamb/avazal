import { describe, expect, test } from "bun:test";
import {
  SETTINGS_ENTRIES,
  sectionAtPath,
  settingsSection,
} from "@/settings/settings-sections";

describe("settings sections", () => {
  test("every section has a unique id and path", () => {
    const items = SETTINGS_ENTRIES;
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(new Set(items.map((item) => item.to)).size).toBe(items.length);
  });

  test("a section knows the group it belongs to", () => {
    expect(settingsSection("drafts")).toEqual({
      id: "drafts",
      label: "Drafts",
      command: "Draft settings",
      to: "/settings/drafts",
      feature: "gmail",
      group: "AI",
    });
  });

  test("the current path resolves to its section", () => {
    expect(sectionAtPath("/settings/members")?.id).toBe("members");
    expect(sectionAtPath("/settings/drafts?edit=new")?.id).toBe("drafts");
    expect(sectionAtPath("/settings/slack")?.id).toBe("slack");
    expect(sectionAtPath("/settings/slack-import")?.id).toBe("slack-import");
    expect(sectionAtPath("/settings")).toBeNull();
    expect(sectionAtPath("/inbox")).toBeNull();
  });
});
