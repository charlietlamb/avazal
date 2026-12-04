import { describe, expect, test } from "bun:test";
import { FEATURES_OFF } from "@avazal/schema/workspace-features";
import {
  SETTINGS_ENTRIES,
  sectionAtPath,
  settingsSection,
  visibleGroups,
} from "@/settings/settings-sections";
import { featureSwitches } from "@/workspace-features/use-workspace-features";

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
      to: "/w/settings/drafts",
      feature: "gmail",
      group: "Mail",
    });
  });

  test("mail and calendar groups follow the workspace's apps", () => {
    const labels = (gmail: boolean, calendar: boolean) =>
      visibleGroups(
        false,
        featureSwitches({ ...FEATURES_OFF, gmail, calendar })
      ).map((group) => group.label);
    expect(labels(true, true)).toContain("Mail");
    expect(labels(true, true)).toContain("Calendar");
    expect(labels(false, true)).not.toContain("Mail");
    expect(labels(true, false)).not.toContain("Calendar");
    expect(labels(false, false)).not.toContain("Mail");
  });

  test("the current path resolves to its section", () => {
    expect(sectionAtPath("/w/settings/members")?.id).toBe("members");
    expect(sectionAtPath("/w/settings/drafts?edit=new")?.id).toBe("drafts");
    expect(sectionAtPath("/w/settings/slack")?.id).toBe("slack");
    expect(sectionAtPath("/w/settings/slack-import")?.id).toBe("slack-import");
    expect(sectionAtPath("/w/settings")).toBeNull();
    expect(sectionAtPath("/w/inbox")).toBeNull();
  });
});
