import { describe, expect, test } from "bun:test";
import type { ChatPreferences } from "@avazal/schema/chat-saved";
import { resolvePreferences } from "./preference-merge";

const DEFAULTS: ChatPreferences = {
  desktopNotifications: true,
  notifyAbout: "mentions",
  threadReplies: true,
  vipsWhilePaused: true,
  dndWhileOpen: false,
  keywords: [],
  reminderTime: "09:00",
  showPreview: true,
  density: "comfortable",
  names: "display",
  sort: "alphabetical",
  dmsTab: false,
  dmAvatars: true,
  hideMuted: false,
  sidebarShow: "all",
};

describe("resolvePreferences", () => {
  test("nothing stored resolves to the defaults", () => {
    expect(resolvePreferences(undefined)).toEqual(DEFAULTS);
  });

  test("stored keys win over defaults and the patch wins over both", () => {
    expect(
      resolvePreferences(
        { density: "compact", sort: "recent", retired: "x" },
        { sort: "alphabetical", keywords: ["harbor"] }
      )
    ).toEqual({
      ...DEFAULTS,
      density: "compact",
      keywords: ["harbor"],
    });
  });

  test("a stored value that no longer validates falls back to defaults", () => {
    expect(
      resolvePreferences({ density: "huge", dmsTab: true }, { hideMuted: true })
    ).toEqual({ ...DEFAULTS, hideMuted: true });
  });
});
